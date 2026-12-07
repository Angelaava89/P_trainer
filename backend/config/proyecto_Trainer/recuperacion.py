from urllib.parse import urlencode

from bson import ObjectId
from bson.errors import InvalidId
from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.core import signing
from django.utils.crypto import constant_time_compare, salted_hmac
from rest_framework import serializers
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import UsuarioModel
from .correo import enviar_correo_recuperacion


SALT = "ptrainer.recuperacion"
VIGENCIA_SEGUNDOS = 30 * 60


class SolicitudRecuperacion(serializers.Serializer):
    correo = serializers.EmailField(max_length=254)


class ConfirmacionRecuperacion(serializers.Serializer):
    token = serializers.CharField(max_length=1024)
    password = serializers.CharField(
        min_length=8, max_length=128, write_only=True
    )
    confirmar = serializers.CharField(max_length=128, write_only=True)

    def validate(self, datos):
        if self.initial_data["password"] != self.initial_data["confirmar"]:
            raise serializers.ValidationError(
                {"confirmar": "Las contraseñas no coinciden."}
            )
        return datos


def huella(usuario):
    return salted_hmac(
        "ptrainer.recuperacion.estado",
        f"{usuario.pk}:{usuario.correo}:{usuario.password}",
        algorithm="sha256",
    ).hexdigest()


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def solicitar_recuperacion(request):
    formulario = SolicitudRecuperacion(data=request.data)
    formulario.is_valid(raise_exception=True)
    correo = formulario.validated_data["correo"].strip().lower()
    usuario = UsuarioModel.objects.filter(correo=correo).first()

    if usuario is not None:
        token = signing.dumps(
            {"uid": str(usuario.pk), "estado": huella(usuario)},
            salt=SALT,
        )
        enlace = f"{settings.PASSWORD_RESET_URL}?{urlencode({'token': token})}"
        enviar_correo_recuperacion(
            destinatario=usuario.correo,
            enlace=enlace,
        )

    return Response(
        {"mensaje": "Si el correo está registrado, recibirás un enlace."},
        status=202,
    )


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def confirmar_recuperacion(request):
    formulario = ConfirmacionRecuperacion(data=request.data)
    formulario.is_valid(raise_exception=True)
    datos = formulario.validated_data
    enlace_invalido = {"mensaje": "El enlace es inválido o venció."}

    try:
        contenido = signing.loads(
            datos["token"], salt=SALT, max_age=VIGENCIA_SEGUNDOS
        )
        usuario_id = ObjectId(contenido["uid"])
    except (signing.BadSignature, InvalidId, KeyError, TypeError):
        return Response(enlace_invalido, status=400)

    usuario = UsuarioModel.objects.filter(pk=usuario_id).first()
    if usuario is None or not constant_time_compare(
        contenido["estado"], huella(usuario)
    ):
        return Response(enlace_invalido, status=400)

    actualizados = UsuarioModel.objects.filter(
        pk=usuario.pk,
        correo=usuario.correo,
        password=usuario.password,
    ).update(password=make_password(datos["password"]))

    if actualizados != 1:
        return Response(enlace_invalido, status=400)

    return Response({"mensaje": "Tu contraseña se actualizó."})