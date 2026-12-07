"""Evita que la app (o cualquiera) reciba páginas de error HTML de Django.

Con DEBUG=True, un error sin controlar devuelve la página amarilla de depuración,
que muestra rutas, configuración e IPs del servidor. Con DEBUG=False, Django devuelve
una página HTML genérica. En ambos casos este middleware la reemplaza por un JSON
con un mensaje para el usuario. El detalle del error sigue en los logs del servidor.
"""
import logging

from django.http import JsonResponse

logger = logging.getLogger(__name__)

MENSAJES = {
    400: "La solicitud no es válida.",
    403: "No tienes permiso para realizar esta acción.",
    404: "No se encontró lo que buscas.",
    405: "Método no permitido.",
}
MENSAJE_ERROR_SERVIDOR = "Se ha caído el sistema, intenta nuevamente más tarde."


class RespuestasJSONMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        respuesta = self.get_response(request)
        if respuesta.status_code < 400:
            return respuesta
        tipo = respuesta.get("Content-Type", "")
        if "application/json" in tipo:
            return respuesta  # errores de la API (DRF) que ya vienen en JSON

        codigo = respuesta.status_code
        if codigo >= 500:
            logger.error("Error %s en %s %s (respuesta HTML reemplazada por JSON)",
                         codigo, request.method, request.path)
        mensaje = MENSAJE_ERROR_SERVIDOR if codigo >= 500 else MENSAJES.get(codigo, "La solicitud no se pudo procesar.")
        return JsonResponse({"detail": mensaje}, status=codigo)
