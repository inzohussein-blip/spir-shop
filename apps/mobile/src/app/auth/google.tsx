import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { ActivityIndicator, View } from "react-native"
import Button from "../../components/Button"
import Text from "../../components/Text"
import { COLORS } from "../../lib/config"
import { useCustomer } from "../../lib/customer"

/**
 * Return page of a Google sign-in in the web app (the server sends the code
 * here). On Android/iOS the code comes back through the app's deep link instead.
 */
export default function GoogleReturn() {
  const { code, state, error } = useLocalSearchParams<{ code?: string; state?: string; error?: string }>()
  const { finishGoogle } = useCustomer()
  const router = useRouter()
  const [failed, setFailed] = useState<string | null>(error ? "تم إلغاء تسجيل الدخول" : null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current || !code || !state) return
    started.current = true
    finishGoogle(code, state)
      .then(() => router.replace({ pathname: "/complete-profile", params: { next: "/account" } }))
      .catch((e) => setFailed((e as Error).message))
  }, [code, state, finishGoogle, router])

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32, backgroundColor: COLORS.bg }}>
      {failed ? (
        <>
          <Text style={{ textAlign: "center" }}>{failed}</Text>
          <Button label="رجوع" onPress={() => router.replace("/login")} />
        </>
      ) : (
        <>
          <ActivityIndicator color={COLORS.primary} />
          <Text>جاري تسجيل الدخول...</Text>
        </>
      )}
    </View>
  )
}
