import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../api/client';
import Campo from '../components/Campo';
import FondoThomas from '../components/FondoThomas';
import LogoMarca from '../components/LogoMarca';
import { colors } from '../constants/theme';
import '../global.css';

export default function RecuperarContrasena() {
  const router = useRouter();
  const [correo, setCorreo] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviarEnlace() {
    if (enviando) return;

    const email = correo.trim().toLowerCase();

    if (!email) {
      Alert.alert('Correo obligatorio', 'Ingresa tu correo electrónico.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Correo inválido', 'Ingresa un correo electrónico válido.');
      return;
    }

    setEnviando(true);

    try {
      const respuesta = await api('/recuperar-contrasena/', {
        method: 'POST',
        body: { correo: email },
      });

      Alert.alert('Revisa tu correo', respuesta.mensaje);
    } catch (error) {
      Alert.alert(
        'No se pudo enviar la solicitud',
        error.message || 'Inténtalo nuevamente.'
      );
    } finally {
      setEnviando(false);
    }
  }

  function volver() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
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
              <Ionicons
                name="chevron-back"
                size={26}
                color={colors.blanco}
              />
            </TouchableOpacity>

            <LogoMarca conSalida={false} />
          </View>

          <Text className="text-blanco text-3xl font-masthead">
            Recupera tu contraseña
          </Text>

          <Text className="text-blanco/50 text-sm mt-2 mb-8">
            Ingresa el correo asociado a tu cuenta para recibir un enlace.
          </Text>

          <Campo
            icon="mail-outline"
            placeholder="Correo electrónico"
            accessibilityLabel="Correo electrónico"
            value={correo}
            onChangeText={setCorreo}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
          />

          <TouchableOpacity
            onPress={enviarEnlace}
            disabled={enviando}
            accessibilityRole="button"
            className="bg-azulClaro rounded-xl py-4 items-center mt-6"
            style={{ opacity: enviando ? 0.6 : 1 }}
          >
            <Text className="text-blanco font-bold">
              {enviando ? 'Enviando…' : 'Enviar enlace'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}