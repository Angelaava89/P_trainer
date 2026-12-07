import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../api/client';
import Campo from '../components/Campo';
import FondoThomas from '../components/FondoThomas';
import LogoMarca from '../components/LogoMarca';
import { colors } from '../constants/theme';
import '../global.css';

export default function RestablecerContrasena() {
  const router = useRouter();
  const { token } = useLocalSearchParams();

  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enlaceRechazado, setEnlaceRechazado] = useState(false);

  const tieneToken = typeof token === 'string' && token.length > 0;
  const mostrarFormulario = tieneToken && !enlaceRechazado;

  function volver() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
    }
  }

  async function guardarContrasena() {
    if (enviando || !mostrarFormulario) return;

    const longitud = password.trim().length;

    if (!password.trim() || !confirmar.trim()) {
      Alert.alert('Campos obligatorios', 'Completa ambos campos.');
      return;
    }

    if (longitud < 8 || longitud > 128) {
      Alert.alert('Contraseña inválida', 'Usa entre 8 y 128 caracteres.');
      return;
    }

    if (password !== confirmar) {
      Alert.alert(
        'Las contraseñas no coinciden',
        'Revisa ambos campos e inténtalo nuevamente.'
      );
      return;
    }

    setEnviando(true);

    try {
        await api('/restablecer-contrasena/', {
            method: 'POST',
            body: { token, password, confirmar },
        });

            Alert.alert('Contraseña actualizada', 'Ya puedes iniciar sesión.', [
            {
            text: 'Ir a iniciar sesión',
            onPress: () => router.replace('/login'),
            },
        ]);
        } catch (error) {
      if (
        error.status === 400 &&
        error.message === 'El enlace es inválido o venció.'
      ) {
        setEnlaceRechazado(true);
        setPassword('');
        setConfirmar('');
        return;
      }

      Alert.alert(
        'No se pudo actualizar la contraseña',
        error.message || 'Inténtalo nuevamente.'
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-carbon" edges={['top', 'bottom']}>
      <FondoThomas
        imagen={require('../../assets/images/fondos/fondo_login.jpg')}
      />

      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="px-6 pt-3">
          <View className="flex-row items-center justify-between mb-8">
            <TouchableOpacity
              onPress={volver}
              accessibilityRole="button"
              accessibilityLabel="Volver"
            >
              <Ionicons name="chevron-back" size={26} color={colors.blanco} />
            </TouchableOpacity>

            <LogoMarca conSalida={false} />
          </View>

          <Text className="text-blanco text-3xl font-masthead">
            Restablece tu contraseña
          </Text>

          {mostrarFormulario ? (
            <>
              <Text className="text-blanco/50 text-sm mt-2 mb-8">
                Ingresa tu contraseña nueva dos veces. Usa al menos 8 caracteres.
              </Text>

              <Campo
                icon="lock-closed-outline"
                placeholder="Nueva contraseña"
                accessibilityLabel="Nueva contraseña"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
              />

              <Campo
                icon="lock-closed-outline"
                placeholder="Confirmar contraseña"
                accessibilityLabel="Confirmar contraseña"
                value={confirmar}
                onChangeText={setConfirmar}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />

              <TouchableOpacity
                onPress={guardarContrasena}
                disabled={enviando}
                accessibilityRole="button"
                className="bg-azulClaro rounded-xl py-4 items-center mt-6"
                style={{ opacity: enviando ? 0.6 : 1 }}
              >
                <Text className="text-blanco font-bold">
                  {enviando ? 'Guardando…' : 'Guardar contraseña'}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text className="text-blanco/50 text-sm mt-2 mb-8">
                {enlaceRechazado
                  ? 'El enlace es inválido o venció. Solicita uno nuevo.'
                  : 'Abre el enlace que recibiste por correo o solicita uno nuevo.'}
              </Text>

              <TouchableOpacity
                onPress={() => router.replace('/recuperar-contrasena')}
                accessibilityRole="button"
                className="bg-azulClaro rounded-xl py-4 items-center"
              >
                <Text className="text-blanco font-bold">
                  Solicitar enlace nuevo
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}