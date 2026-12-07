import json
import logging
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from django.conf import settings
from django.core.mail import send_mail


logger = logging.getLogger(__name__)


def enviar_correo_recuperacion(*, destinatario, enlace):
    asunto = "Restablece tu contraseña de Classic Physique"
    mensaje = (
        "Solicitaste restablecer tu contraseña de Classic Physique.\n\n"
        f"Abre este enlace en los próximos 30 minutos:\n{enlace}\n\n"
        "Si no solicitaste este cambio, puedes ignorar este correo."
    )

    if not settings.RESEND_API_KEY:
        if settings.DEBUG:
            send_mail(asunto, mensaje, settings.DEFAULT_FROM_EMAIL, [destinatario])
        else:
            logger.error("Falta configurar RESEND_API_KEY.")
        return

    datos = {
        "from": settings.RESEND_FROM_EMAIL,
        "to": [destinatario],
        "subject": asunto,
        "text": mensaje,
    }

    solicitud = Request(
        "https://api.resend.com/emails",
        data=json.dumps(datos).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {settings.RESEND_API_KEY}",
            "Content-Type": "application/json",
            "User-Agent": "PTrainer/1.0",
        },
        method="POST",
    )

    try:
        with urlopen(solicitud, timeout=8) as respuesta:
            resultado = json.load(respuesta)
    except HTTPError as error:
        logger.warning("Resend rechazó el correo. Estado HTTP %s.", error.code)
        return
    except (URLError, TimeoutError, ValueError):
        logger.warning("No se pudo completar la solicitud a Resend.")
        return

    logger.info("Resend aceptó el correo. ID: %s", resultado.get("id"))