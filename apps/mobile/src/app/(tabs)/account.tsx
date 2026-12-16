import Constants from "expo-constants"
import { useRouter } from "expo-router"
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Icon, { IconName } from "../../components/Icon"
import Text from "../../components/Text"
import { COLORS, SHADOW, TAB_SPACE } from "../../lib/config"
import { useCustomer } from "../../lib/customer"
import { useStore } from "../../lib/store"

/** Profile (design: "profile"): avatar, name, settings cog, then one card with the account rows. */
export default function AccountScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { address, addresses, orderIds, wishlist, deleteAddress, features, tenant } = useStore()
  const { customer, signOut } = useCustomer()
  const accountName = customer ? `${customer.first_name ?? ""} ${customer.last_name ?? ""}`.trim() : ""
  const name = accountName || (address ? `${address.firstName} ${address.lastName}`.trim() : "أهلاً بك")
  const initial = (accountName || address?.firstName || "S").trim()[0]

  const clearData = () => {
    const go = async () => {
      for (const a of addresses) await deleteAddress(a.id)
    }
    if (Platform.OS === "web") return go()
    Alert.alert("مسح بياناتي", "راح ننسى اسمك وعناوينك على هذا الجهاز. طلباتك تبقى محفوظة بالمتجر.", [
      { text: "إلغاء", style: "cancel" },
      { text: "مسح", style: "destructive", onPress: go },
    ])
  }

  const allRows: ({ icon: IconName; label: string; hint?: string; onPress: () => void; testID?: string } | false)[] = [
    { icon: "map-pin", label: "عنوان التوصيل", hint: address?.label, onPress: () => router.push("/address"), testID: "account-address" },
    { icon: "package", label: "طلباتي", hint: orderIds.length ? String(orderIds.length) : undefined, onPress: () => router.push("/orders"), testID: "account-orders" },
    { icon: "credit-card", label: "طريقة الدفع", hint: "عند الاستلام", onPress: () => router.push("/about") },
    features.wishlist && { icon: "heart", label: "المفضلة", hint: wishlist.length ? String(wishlist.length) : undefined, onPress: () => router.push("/wishlist"), testID: "account-wishlist" },
    { icon: "star", label: "قيّمي التطبيق", onPress: () => router.push("/feedback"), testID: "account-feedback" },
    customer
      ? { icon: "log-out", label: "تسجيل الخروج", hint: customer.email, onPress: () => signOut(), testID: "account-sign-out" }
      : { icon: "log-out", label: "مسح بياناتي من الجهاز", onPress: clearData },
  ]
  const rows = allRows.filter((r): r is Exclude<(typeof allRows)[number], false> => !!r)

  return (
    <ScrollView style={{ backgroundColor: COLORS.bg }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 50, paddingBottom: 30 + TAB_SPACE, gap: 40 }}>
      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.sub}>{customer?.phone || customer?.email || address?.phone || "بياناتك محفوظة على جهازك"}</Text>
        </View>
        <Pressable onPress={() => router.push("/settings")} hitSlop={10} accessibilityLabel="الإعدادات" testID="open-settings">
          <Icon name="settings" size={22} color={COLORS.primaryDark} />
        </Pressable>
      </View>

      {!customer && tenant?.auth?.google ? (
        <Pressable style={styles.loginCard} onPress={() => router.push("/login")} testID="account-login">
          <Icon name="log-in" size={20} color={COLORS.onPrimary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.loginTitle}>سجّل دخولك بحساب Google</Text>
            <Text style={styles.loginSub}>طلباتك وعناوينك تنحفظ بحسابك وتشوفها من أي جهاز</Text>
          </View>
          <Icon name="chevron-left" size={20} color={COLORS.onPrimary} />
        </Pressable>
      ) : null}
      {customer && !customer.phone ? (
        <Pressable style={[styles.loginCard, { backgroundColor: COLORS.saleSoft }]} onPress={() => router.push("/complete-profile")} testID="account-add-phone">
          <Icon name="phone" size={20} color={COLORS.sale} />
          <Text style={[styles.loginTitle, { color: COLORS.text, flex: 1 }]}>أضف رقم هاتفك حتى نتواصل وياك بخصوص طلباتك</Text>
          <Icon name="chevron-left" size={20} />
        </Pressable>
      ) : null}

      <View style={styles.card}>
        {rows.map((r, i) => (
          <Pressable key={r.label} style={[styles.row, i === rows.length - 1 && { borderBottomWidth: 0 }]} onPress={r.onPress} testID={r.testID}>
            <Icon name={r.icon} size={19} color="#a7a9b7" />
            <Text style={styles.rowText}>{r.label}</Text>
            {r.hint ? <Text style={styles.hint}>{r.hint}</Text> : null}
            <Icon name="chevron-left" size={20} />
          </Pressable>
        ))}
      </View>
      <Text style={styles.version}>Spir Shop {Constants.expoConfig?.version ?? ""}</Text>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: 18 },
  avatar: { width: 70, height: 70, borderRadius: 35, backgroundColor: "#f2a1a1", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontSize: 28, fontWeight: "700" },
  name: { fontSize: 17, fontWeight: "700" },
  sub: { fontSize: 12, color: COLORS.text, textAlign: "left" },
  card: { backgroundColor: "#fff", borderRadius: 16, paddingHorizontal: 10, borderWidth: 1, borderColor: "#f2f2f2", ...SHADOW, shadowOpacity: 0.08, elevation: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, height: 70, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "#f2f2f2" },
  rowText: { flex: 1, fontSize: 15, fontWeight: "500" },
  hint: { fontSize: 12, color: COLORS.muted },
  loginCard: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: COLORS.primary, borderRadius: 16, padding: 16, marginTop: -20 },
  loginTitle: { color: COLORS.onPrimary, fontSize: 15, fontWeight: "700" },
  loginSub: { color: COLORS.onPrimary, fontSize: 12, opacity: 0.85, marginTop: 2 },
  version: { textAlign: "center", fontSize: 11, color: "#c4c4c4" },
})
