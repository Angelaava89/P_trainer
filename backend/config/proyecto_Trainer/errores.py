"""Convierte los errores de conexión con Mongo en una respuesta JSON clara."""
import logging

from pymongo.errors import PyMongoError
from rest_framework import status
from rest_framework.exceptions import ParseError
from rest_framework.response import Response
from rest_framework.views import exception_handler

from database import ConfiguracionError

logger = logging.getLogger(__name__)


def manejador_errores(exc, context):
    if isinstance(exc, ConfiguracionError):
        logger.error("%s", exc)
        return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

    if isinstance(exc, PyMongoError):
        # El detalle queda en la consola de runserver, no se le manda a la app
        logger.exception("Error de MongoDB")
        return Response(
            {"detail": "No se pudo conectar con la base de datos. Intenta de nuevo en un momento."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    if isinstance(exc, ParseError):
        # JSON mal formado: no se devuelve el detalle técnico del parser
        return Response({"detail": "La solicitud no es válida."}, status=status.HTTP_400_BAD_REQUEST)

    respuesta = exception_handler(exc, context)
    if respuesta is None:
        # Error no controlado dentro de una vista de la API: mensaje genérico, detalle solo en el log
        logger.exception("Error no controlado en la API")
        return Response(
            {"detail": "Se ha caído el sistema, intenta nuevamente más tarde."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    return respuesta
