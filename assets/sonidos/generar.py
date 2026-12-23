
import math
import os
import struct
import wave

TASA = 44100
CARPETA = os.path.dirname(os.path.abspath(__file__))

def nota(frecuencia, duracion, volumen=0.5, caida=6.0, armonicos=(1.0, 0.3, 0.1), aspereza=0.0, vibrato=0.0):
    muestras = []
    n = int(TASA * duracion)
    for i in range(n):
        t = i / TASA
        envolvente = min(1.0, t / 0.006) * math.exp(-caida * t / duracion)
        f = frecuencia * (1 + vibrato * math.sin(2 * math.pi * 7 * t))
        valor = sum(a * math.sin(2 * math.pi * f * (k + 1) * t) for k, a in enumerate(armonicos))
        if aspereza:
            valor += aspereza * (1 if math.sin(2 * math.pi * f * t) > 0 else -1)
        muestras.append(volumen * envolvente * valor / (sum(armonicos) + aspereza))
    return muestras

def silencio(duracion):
    return [0.0] * int(TASA * duracion)

def guardar(nombre, muestras):
    ruta = os.path.join(CARPETA, nombre)
    with wave.open(ruta, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(TASA)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, m)) * 32000)) for m in muestras))
    print("escrito:", ruta)

guardar("termino.wav", nota(523.25, 0.09) + nota(659.25, 0.09) + nota(783.99, 0.09) + nota(1046.5, 0.35, caida=4))
guardar("error.wav", nota(392.0, 0.18, aspereza=0.35, caida=3) + silencio(0.03) + nota(277.18, 0.32, aspereza=0.35, caida=3))
guardar("pregunta.wav", nota(1318.5, 0.16, armonicos=(1.0, 0.5, 0.25, 0.12), caida=5) + silencio(0.06) + nota(1318.5, 0.3, armonicos=(1.0, 0.5, 0.25, 0.12), caida=5))
guardar("contexto.wav", nota(220.0, 0.7, volumen=0.6, caida=2.5, vibrato=0.02))
guardar("sesion.wav", nota(587.33, 0.07, armonicos=(1.0, 0.15), caida=9) + silencio(0.09) + nota(587.33, 0.07, armonicos=(1.0, 0.15), caida=9))
