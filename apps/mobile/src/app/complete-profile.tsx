import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useState } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native"
import { Field, isValidPhone, normalizePhone } from "../components/AddressForm"
import Button from "../components/Button"
import Header from "../components/Header"
import Text from "../components/Text"
import { COLORS } from "../lib/config"
import { useCustomer } from "../lib/customer"

/**
 * After signing in with Google: name and phone number. The phone is the number
 * the store calls to confirm orders; it is not verified by SMS.
 */
export default function CompleteProfileScreen() {
  const router = useRouter()
  const { next } = useLocalSearchParams<{ next?: string }>()
  const { customer, updateProfile } = useCustomer()
  const [firstName, setFirstName] = useState(customer?.first_name ?? "")
  const [lastName, setLastName] = useState(customer?.last_name ?? "")
  const [phone, setPhone] = useState(customer?.phone ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const done = () => router.replace((next as never) || "/account")

  useEffect(() => {
    if (!customer) return
    setFirstName((v) => v || customer.first_name || "")
    setLastName((v) => v || customer.last_name || "")
    setPhone((v) => v || customer.phone || "")
  }, [customer])

  const save = async () => {
    setError(null)
    if (!firstName.trim()) return setError("اكتب اسمك")
    if (!isValidPhone(phone)) return setError("رقم الهاتف غير صحيح (مثال: 07701234567)")
    setBusy(true)
    try {
      await updateProfile({ first_name: firstName.trim(), last_name: lastName.trim(), phone: normalizePhone(phone) })
      done()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Header title="بياناتك" onBack={done} />
      <ScrollView contentContainerStyle={{ padding: 24, gap: 20 }} keyboardShouldPersistTaps="handled">
        {customer?.email ? <Text style={styles.email}>{customer.email}</Text> : null}
        <Text style={styles.hint}>رقم الهاتف نتصل بيه حتى نأكد طلبك قبل التوصيل.</Text>
        <View style={{ flexDirection: "row", gap: 16 }}>
          <Field label="الاسم" required value={firstName} onChangeText={setFirstName} testID="profile-first-name" />
          <Field label="اللقب" value={lastName} onChangeText={setLastName} />
        </View>
        <Field label="رقم الهاتف" required value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="07XX XXX XXXX" testID="profile-phone" />
        {error ? <Text style={{ color: COLORS.danger, textAlign: "center" }}>{error}</Text> : null}
        <Button label="حفظ" onPress={save} loading={busy} testID="profile-save" />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  email: { fontSize: 14, color: COLORS.muted, textAlign: "center" },
  hint: { fontSize: 13, color: COLORS.muted, lineHeight: 21 },
})
