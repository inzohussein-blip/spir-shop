import { useLocalSearchParams, useRouter } from "expo-router"
import { useState } from "react"
import { StyleSheet, View } from "react-native"
import GoogleButton from "../components/GoogleButton"
import Header from "../components/Header"
import Icon from "../components/Icon"
import Text from "../components/Text"
import { COLORS } from "../lib/config"
import { useCustomer } from "../lib/customer"
import { useStore } from "../lib/store"

/** Sign in with Google. After the first sign-in the app asks for a phone number. */
export default function LoginScreen() {
  const router = useRouter()
  const { next } = useLocalSearchParams<{ next?: string }>()
  const { signInWithGoogle } = useCustomer()
  const { tenant } = useStore()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const go = async () => {
    setBusy(true)
    setError(null)
    try {
      const ok = await signInWithGoogle()
      if (ok) router.replace({ pathname: "/complete-profile", params: { next: next ?? "/account" } })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <Header title="تسجيل الدخول" />
      <View style={styles.body}>
        <View style={styles.icon}>
          <Icon name="user" size={34} />
        </View>
        <Text style={styles.title}>{`أهلاً بيك في ${tenant?.branding.app_name ?? "المتجر"}`}</Text>
        <Text style={styles.sub}>سجّل دخولك حتى تنحفظ طلباتك وعناوينك بحسابك، وتشوفها من أي جهاز.</Text>
        {tenant?.auth?.google === false ? (
          <Text style={[styles.sub, { color: COLORS.danger }]}>تسجيل الدخول غير مفعّل بهذا المتجر بعد.</Text>
        ) : (
          <GoogleButton onPress={go} busy={busy} />
        )}
        {error ? <Text style={{ color: COLORS.danger, textAlign: "center" }}>{error}</Text> : null}
        <Text style={styles.note}>تقدر تطلب بدون حساب أيضاً، والدفع عند الاستلام.</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  body: { flex: 1, padding: 28, gap: 16, justifyContent: "center" },
  icon: { alignSelf: "center", width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.soft, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  sub: { fontSize: 14, color: COLORS.muted, textAlign: "center", lineHeight: 22, marginBottom: 10 },
  note: { fontSize: 12, color: COLORS.muted, textAlign: "center", marginTop: 8 },
})
