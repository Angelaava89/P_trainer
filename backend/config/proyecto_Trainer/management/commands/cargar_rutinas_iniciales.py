"""Carga en Mongo las rutinas y ejercicios que antes estaban escritos en src/lib/rutinas.js.

Uso (desde backend/config):
    python manage.py cargar_rutinas_iniciales            # guarda en la base
    python manage.py cargar_rutinas_iniciales --simular  # solo muestra lo que haría

Se puede ejecutar varias veces: no duplica ejercicios (se comparan por nombre)
ni la rutina (se compara por nombre). Después de cargarla, el admin la edita o
elimina desde su panel como cualquier otra rutina predeterminada.
"""
import re

from bson import ObjectId
from django.core.management.base import BaseCommand
from django.utils import timezone

from database import get_db
from proyecto_Trainer.catalogo_rutinas import rutina_a_api, rutina_desde_api

# Ejercicios de la rutina "Split App principiante" (copiados de EJERCICIOS_INICIALES).
EJERCICIOS = [{'nombre': 'Plano Banca',
  'grupo': 'Pecho, Tríceps, Hombro anterior',
  'equipo': 'Barra y banco plano',
  'descripcion': 'Acostado en banco plano, baja la barra controlada hasta el pecho y empújala hasta estirar '
                 'los brazos.',
  'series': '3',
  'repeticiones': '6–8 reps',
  'descanso': '3 min'},
 {'nombre': 'Inclinado mancuernas',
  'grupo': 'Pecho superior, Hombro anterior, Tríceps',
  'equipo': 'Mancuernas y banco inclinado',
  'descripcion': 'En banco inclinado (30–45°), baja las mancuernas a los lados del pecho y súbelas '
                 'juntándolas arriba.',
  'series': '3',
  'repeticiones': '8–12 reps',
  'descanso': '2 min'},
 {'nombre': 'Inclinado máquina de press',
  'grupo': 'Pecho superior, Tríceps',
  'equipo': 'Máquina de press inclinado',
  'descripcion': 'Sentado en la máquina de press inclinado, empuja las manillas hacia adelante y arriba sin '
                 'bloquear los codos.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '2 min'},
 {'nombre': 'Dips fallo',
  'grupo': 'Pecho inferior, Tríceps',
  'equipo': 'Paralelas o anillas',
  'descripcion': 'Apoyado en paralelas o anillas, baja el cuerpo doblando los codos y vuelve a subir hasta '
                 'estirar los brazos. Repite hasta el fallo.',
  'series': '3',
  'repeticiones': 'Al fallo',
  'descanso': '30 seg'},
 {'nombre': 'Skullcrushers con barra',
  'grupo': 'Tríceps',
  'equipo': 'Barra y banco plano',
  'descripcion': 'Acostado, baja la barra hacia la frente doblando solo los codos y vuelve a estirar los '
                 'brazos.',
  'series': '3',
  'repeticiones': '6–8 reps',
  'descanso': '2 min'},
 {'nombre': 'Extensión de tríceps con barra en polea',
  'grupo': 'Tríceps',
  'equipo': 'Polea alta con barra',
  'descripcion': 'De pie frente a la polea alta, empuja la barra hacia abajo con los codos pegados al '
                 'cuerpo.',
  'series': '3',
  'repeticiones': '8–12 reps',
  'descanso': '2 min'},
 {'nombre': 'Extensión de tríceps con cuerda',
  'grupo': 'Tríceps',
  'equipo': 'Polea alta con cuerda',
  'descripcion': 'Con la cuerda en la polea alta, empuja hacia abajo y separa las manos al final del '
                 'movimiento.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '2 min'},
 {'nombre': 'Rows con barra',
  'grupo': 'Espalda, Bíceps, Hombro posterior',
  'equipo': 'Barra',
  'descripcion': 'Inclinado hacia adelante con la espalda recta, tira de la barra hacia el abdomen juntando '
                 'las escápulas.',
  'series': '3',
  'repeticiones': '6–8 reps',
  'descanso': '3 min'},
 {'nombre': 'Remo en T o máquina',
  'grupo': 'Espalda media, Dorsales, Bíceps',
  'equipo': 'Barra T o máquina de remo',
  'descripcion': 'En la barra T o en la máquina de remo, tira hacia el pecho manteniendo el pecho arriba.',
  'series': '3',
  'repeticiones': '8–12 reps',
  'descanso': '2 min'},
 {'nombre': 'Jalón al pecho agarre inverso',
  'grupo': 'Dorsales, Bíceps',
  'equipo': 'Polea alta',
  'descripcion': 'Sentado en la polea, con las palmas hacia ti, baja la barra hacia la parte alta del pecho '
                 'llevando los codos hacia abajo.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '2 min'},
 {'nombre': 'Curl de bíceps con barra',
  'grupo': 'Bíceps',
  'equipo': 'Barra',
  'descripcion': 'De pie, sube la barra doblando los codos sin balancear el cuerpo y bájala lento.',
  'series': '3',
  'repeticiones': '6–8 reps',
  'descanso': '2 min'},
 {'nombre': 'Curl en banco Scott concentrado a 1 brazo',
  'grupo': 'Bíceps',
  'equipo': 'Banco Scott y mancuerna',
  'descripcion': 'Con el brazo apoyado en el banco Scott, sube la mancuerna concentrándote en el bíceps, un '
                 'brazo a la vez.',
  'series': '3',
  'repeticiones': '8–12 reps',
  'descanso': '2 min'},
 {'nombre': 'Hammer curls',
  'grupo': 'Bíceps, Antebrazo',
  'equipo': 'Mancuernas',
  'descripcion': 'Con las palmas mirándose (agarre martillo), sube las mancuernas doblando los codos.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '2 min'},
 {'nombre': 'Squats',
  'grupo': 'Cuádriceps, Glúteo, Isquiotibiales',
  'equipo': 'Barra y rack',
  'descripcion': 'Con la barra en la espalda, baja flexionando rodillas y cadera como si te sentaras y '
                 'vuelve a subir.',
  'series': '3',
  'repeticiones': '6–8 reps',
  'descanso': '3 min'},
 {'nombre': 'Prensa abierta',
  'grupo': 'Cuádriceps, Glúteo, Aductores',
  'equipo': 'Máquina de prensa',
  'descripcion': 'En la prensa, con los pies separados y abiertos, baja la plataforma y empújala sin '
                 'bloquear las rodillas.',
  'series': '3',
  'repeticiones': '8–12 reps',
  'descanso': '2 min'},
 {'nombre': 'Extensión de cuádriceps',
  'grupo': 'Cuádriceps',
  'equipo': 'Máquina de extensión',
  'descripcion': 'Sentado en la máquina, estira las piernas hasta arriba y bájalas controlando el peso.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '2 min'},
 {'nombre': 'Peso muerto rumano',
  'grupo': 'Isquiotibiales, Glúteo, Espalda baja',
  'equipo': 'Barra',
  'descripcion': 'Con las piernas casi estiradas, baja la barra pegada a las piernas llevando la cadera '
                 'atrás y vuelve a subir.',
  'series': '3',
  'repeticiones': '6–8 reps',
  'descanso': '3 min'},
 {'nombre': 'Camilla femoral',
  'grupo': 'Isquiotibiales',
  'equipo': 'Máquina de curl femoral',
  'descripcion': 'Acostado boca abajo en la camilla, lleva los talones hacia los glúteos y baja lento.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '2 min'},
 {'nombre': 'Calf raise en máquina o barra Smith con step',
  'grupo': 'Pantorrilla',
  'equipo': 'Máquina o barra Smith con step',
  'descripcion': 'Con la punta de los pies en el step, sube en puntillas lo más alto posible y baja '
                 'estirando el talón.',
  'series': '3',
  'repeticiones': '20–25 reps',
  'descanso': '1:30 min'},
 {'nombre': 'Press militar con barra Smith o mancuernas',
  'grupo': 'Hombro, Tríceps',
  'equipo': 'Barra Smith o mancuernas',
  'descripcion': 'Sentado o de pie, empuja la barra o las mancuernas desde los hombros hasta arriba de la '
                 'cabeza.',
  'series': '3',
  'repeticiones': '6–8 reps',
  'descanso': '2 min'},
 {'nombre': 'Elevaciones frontales con mancuernas',
  'grupo': 'Hombro anterior',
  'equipo': 'Mancuernas',
  'descripcion': 'De pie, sube las mancuernas al frente con los brazos casi estirados hasta la altura de los '
                 'hombros.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '2 min'},
 {'nombre': 'Laterales con mancuernas',
  'grupo': 'Hombro lateral',
  'equipo': 'Mancuernas',
  'descripcion': 'De pie, abre los brazos hacia los lados hasta la altura de los hombros y baja lento.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '2 min'},
 {'nombre': 'Laterales en polea a una mano',
  'grupo': 'Hombro lateral',
  'equipo': 'Polea baja',
  'descripcion': 'De lado a la polea baja, sube el brazo hacia el costado hasta la altura del hombro, una '
                 'mano a la vez.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '1:30 min'},
 {'nombre': 'Posterior en máquina o banca inclinada con mancuernas',
  'grupo': 'Hombro posterior, Espalda alta',
  'equipo': 'Máquina o banco inclinado con mancuernas',
  'descripcion': 'En la máquina o boca abajo en banco inclinado, abre los brazos hacia atrás juntando las '
                 'escápulas.',
  'series': '3',
  'repeticiones': '15–20 reps',
  'descanso': '1:30 min'}]

# Días de la rutina (copiados de RUTINAS_INICIALES). Los ejercicios se indican por nombre.
DIAS = [{'nombre': 'Día 1 · Pecho y tríceps (empuje)',
  'grupo_muscular': ['Pecho', 'Tríceps'],
  'ejercicios': ['Plano Banca',
                 'Inclinado mancuernas',
                 'Inclinado máquina de press',
                 'Dips fallo',
                 'Skullcrushers con barra',
                 'Extensión de tríceps con barra en polea',
                 'Extensión de tríceps con cuerda']},
 {'nombre': 'Día 2 · Espalda y bíceps (tirón)',
  'grupo_muscular': ['Espalda', 'Bíceps'],
  'ejercicios': ['Rows con barra',
                 'Remo en T o máquina',
                 'Jalón al pecho agarre inverso',
                 'Curl de bíceps con barra',
                 'Curl en banco Scott concentrado a 1 brazo',
                 'Hammer curls']},
 {'nombre': 'Día 3 · Pierna',
  'grupo_muscular': ['Pierna'],
  'ejercicios': ['Squats',
                 'Prensa abierta',
                 'Extensión de cuádriceps',
                 'Peso muerto rumano',
                 'Camilla femoral',
                 'Calf raise en máquina o barra Smith con step']},
 {'nombre': 'Día 4 · Hombro',
  'grupo_muscular': ['Hombro'],
  'ejercicios': ['Press militar con barra Smith o mancuernas',
                 'Elevaciones frontales con mancuernas',
                 'Laterales con mancuernas',
                 'Laterales en polea a una mano',
                 'Posterior en máquina o banca inclinada con mancuernas']},
 {'nombre': 'Día 5 · Variable 1 (pecho-empuje)',
  'grupo_muscular': ['Pecho', 'Tríceps'],
  'ejercicios': ['Inclinado mancuernas',
                 'Inclinado máquina de press',
                 'Dips fallo',
                 'Skullcrushers con barra',
                 'Extensión de tríceps con barra en polea',
                 'Extensión de tríceps con cuerda']},
 {'nombre': 'Día 5 · Variable 2 (espalda-tirón)',
  'grupo_muscular': ['Espalda', 'Bíceps'],
  'ejercicios': ['Rows con barra',
                 'Remo en T o máquina',
                 'Jalón al pecho agarre inverso',
                 'Curl de bíceps con barra',
                 'Curl en banco Scott concentrado a 1 brazo',
                 'Hammer curls']}]

RUTINA = {
    "nombre": "Split App principiante",
    "nivel": "Basico",
    "descripcion": "Rutina de 4 días fijos (empuje, tirón, pierna y hombro) más un día 5 variable.",
    "split": {
        "dias_entrenamiento": 5,
        "repetir": True,
        "descripcion": "Días 1 a 4 fijos; el día 5 elige la variable 1 (pecho-empuje) o la 2 (espalda-tirón).",
    },
    "notas_generales": [
        "El día 5 tiene dos variables: haz solo una de ellas cada semana.",
    ],
}


def _reps(texto):
    """'6–8 reps' -> (6, 8, False); 'Al fallo' -> (None, None, True)."""
    numeros = [int(n) for n in re.findall(r"\d+", texto or "")]
    if len(numeros) >= 2:
        return numeros[0], numeros[1], False
    if len(numeros) == 1:
        return numeros[0], numeros[0], False
    return None, None, True


def _segundos(texto):
    """'3 min' -> 180, '1:30 min' -> 90, '30 seg' -> 30."""
    texto = (texto or "").lower()
    m = re.search(r"(\d+):(\d{2})", texto)
    if m:
        return int(m[1]) * 60 + int(m[2])
    m = re.search(r"\d+", texto)
    if not m:
        return None
    return int(m[0]) * (1 if "seg" in texto or texto.strip().endswith("s") else 60)


class Command(BaseCommand):
    help = "Pasa las rutinas predeterminadas que estaban en el código a la colección rutinas_predeterminadas."

    def add_arguments(self, parser):
        parser.add_argument("--simular", action="store_true", help="No guarda nada; solo muestra lo que haría.")

    def handle(self, *args, **opciones):
        simular = opciones["simular"]
        db = get_db()

        # 1) Ejercicios globales: se crean solo los que no existen (mismo formato que la vista ejercicios).
        existentes = {
            str(doc.get("nombre", "")).strip().casefold()
            for doc in db.ejercicios.find({}, {"nombre": 1})
        }
        nuevos = 0
        for ej in EJERCICIOS:
            if ej["nombre"].casefold() in existentes:
                continue
            nuevos += 1
            if not simular:
                db.ejercicios.insert_one({
                    "idEjercicio": str(ObjectId()),
                    "nombre": ej["nombre"],
                    "grupo": ej["grupo"],
                    "equipo": ej["equipo"],
                    "descripcion": ej["descripcion"],
                    "videoTutorial": "",
                })
        self.stdout.write(f"Ejercicios nuevos: {nuevos} (ya existían {len(EJERCICIOS) - nuevos}).")

        # 2) Rutina predeterminada.
        nombre = RUTINA["nombre"]
        if db.rutinas_predeterminadas.find_one(
            {"$or": [{"nombre": nombre}, {"Rutina": nombre}]}, {"_id": 1}
        ):
            self.stdout.write(self.style.WARNING(f"La rutina '{nombre}' ya está en la base; no se vuelve a crear."))
            return

        por_nombre = {ej["nombre"]: ej for ej in EJERCICIOS}
        dias = []
        for orden, dia in enumerate(DIAS, start=1):
            ejercicios = []
            for nombre_ej in dia["ejercicios"]:
                ej = por_nombre[nombre_ej]
                rmin, rmax, al_fallo = _reps(ej["repeticiones"])
                ejercicios.append({
                    "nombre_ejercicio": ej["nombre"],
                    "equipo": ej["equipo"],
                    "series": int(ej["series"]),
                    "reps_min": rmin,
                    "reps_max": rmax,
                    "al_fallo": al_fallo,
                    "descanso_seg": _segundos(ej["descanso"]),
                })
            dias.append({
                "id_dia": f"dia{orden}",
                "orden": orden,
                "nombre": dia["nombre"],
                "grupo_muscular": dia["grupo_muscular"],
                "incluye_abdomen": False,
                "ejercicios": ejercicios,
            })

        documento = rutina_desde_api({**RUTINA, "dias": dias}, db)
        ahora = timezone.now()
        documento["created_at"] = ahora
        documento["updated_at"] = ahora

        total = sum(len(d["ejercicios"]) for d in documento["dias"])
        if simular:
            self.stdout.write(f"Se crearía la rutina '{nombre}' con {len(documento['dias'])} días y {total} ejercicios.")
            return

        resultado = db.rutinas_predeterminadas.insert_one(documento)
        guardada = rutina_a_api(db.rutinas_predeterminadas.find_one({"_id": resultado.inserted_id}), db)
        self.stdout.write(self.style.SUCCESS(
            f"Rutina '{nombre}' creada con id {guardada['id']} ({len(guardada['dias'])} días, {total} ejercicios)."
        ))
