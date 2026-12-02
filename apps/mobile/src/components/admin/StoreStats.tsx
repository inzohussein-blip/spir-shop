import { Image } from "expo-image"
import { useRouter } from "expo-router"
import { useCallback, useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { adminFetch } from "../../lib/admin"
import { COLORS } from "../../lib/config"
import { formatIqd } from "../../lib/format"
import Text from "../Text"
import { adminStyles, Card, ErrorBox } from "./ui"

type Kpi = { value: number; previous: number; change: number | null }
export type Analytics = {
  kpis: { sales: Kpi; orders: Kpi; average_order: Kpi; new_customers: Kpi }
  days: { date: string; sales: number; orders: number }[]
  top_products: { product_id: string; title: string; thumbnail: string | null; quantity: number; revenue: number }[]
  provinces: { province: string; orders: number; sales: number }[]
  low_stock: { variant_id: string; product_id: string; title: string; variant: string; thumbnail: string | null; available: number }[]
  low_stock_threshold: number
}

const PERIODS = [
  { days: 7, label: "٧ أيام" },
  { days: 30, label: "٣٠ يوم" },
  { days: 90, label: "٣ أشهر" },
]

function KpiBox({ title, kpi, money }: { title: string; kpi: Kpi; money?: boolean }) {
  const up = (kpi.change ?? 0) >= 0
  return (
    <Card style={styles.kpi}>
      <Text style={adminStyles.muted}>{title}</Text>
      <Text style={styles.kpiValue} numberOfLines={1} adjustsFontSizeToFit>
        {money ? formatIqd(kpi.value) : String(kpi.value)}
      </Text>
      {kpi.change == null ? (
        <Text style={styles.change}> </Text>
      ) : (
        <Text style={[styles.change, { color: up ? COLORS.accent : COLORS.danger }]}>
          {`‎${up ? "▲" : "▼"} ${Math.abs(kpi.change)}%`}
          <Text style={[styles.change, { color: COLORS.muted }]}> عن قبل</Text>
        </Text>
      )}
    </Card>
  )
}

/** Sales per day as bars; in the right-to-left layout the oldest day is on the right. */
function Bars({ days }: { days: Analytics["days"] }) {
  const [picked, setPicked] = useState<number | null>(null)
  const max = Math.max(1, ...days.map((d) => d.sales))
  const d = picked != null ? days[picked] : null
  return (
    <View style={{ gap: 8 }}>
      <Text style={adminStyles.muted}>
        {d ? `${d.date.slice(8)}/${d.date.slice(5, 7)}: ${formatIqd(d.sales)} · ${d.orders} طلب` : "اضغط على أي يوم لترى تفاصيله"}
      </Text>
      <View style={styles.bars}>
        {days.map((day, i) => (
          <Pressable key={day.date} style={styles.barSlot} onPress={() => setPicked(i === picked ? null : i)} testID={`day-${day.date}`}>
            <View
              style={[
                styles.bar,
                { height: `${Math.max((day.sales / max) * 100, day.sales ? 3 : 0)}%`, opacity: picked == null || picked === i ? 1 : 0.4 },
              ]}
            />
          </Pressable>
        ))}
      </View>
    </View>
  )
}

/**
 * Store performance on the manager's home: sales, orders, average order and
 * new customers against the previous period, sales per day, best sellers,
 * provinces and products running out (same numbers as the web dashboard).
 */
export default function StoreStats({ refreshKey }: { refreshKey: number }) {
  const router = useRouter()
  const [days, setDays] = useState(7)
  const [data, setData] = useState<Analytics | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setError(null)
      setData(await adminFetch<Analytics>(`/admin/app-analytics?days=${days}`))
    } catch (e) {
      setError((e as Error).message)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  return (
    <View style={{ gap: 12 }} testID="store-stats">
      <View style={adminStyles.rowBetween}>
        <Text style={adminStyles.title}>أداء المتجر</Text>
        <View style={styles.periods}>
          {PERIODS.map((p) => (
            <Pressable key={p.days} onPress={() => setDays(p.days)} style={[styles.period, p.days === days && styles.periodActive]}>
              <Text style={[styles.periodText, p.days === days && { color: COLORS.onPrimary }]}>{p.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {error ? <ErrorBox message={error} onRetry={load} /> : null}
      {data ? (
        <>
          <View style={styles.grid}>
            <KpiBox title="المبيعات" kpi={data.kpis.sales} money />
            <KpiBox title="الطلبات" kpi={data.kpis.orders} />
            <KpiBox title="متوسط الطلب" kpi={data.kpis.average_order} money />
            <KpiBox title="زبائن جدد" kpi={data.kpis.new_customers} />
          </View>

          <Card>
            <Text style={[adminStyles.title, { marginBottom: 8 }]}>المبيعات اليومية</Text>
            <Bars days={data.days} />
          </Card>

          {data.top_products.length ? (
            <Card style={{ gap: 10 }}>
              <Text style={adminStyles.title}>الأكثر مبيعاً</Text>
              {data.top_products.slice(0, 5).map((p, i) => (
                <Pressable key={p.product_id} style={styles.line} onPress={() => router.push(`/admin/product/${p.product_id}`)}>
                  <Text style={styles.rank}>{i + 1}</Text>
                  <Image source={p.thumbnail ?? undefined} style={styles.thumb} contentFit="cover" />
                  <Text style={{ flex: 1 }} numberOfLines={1}>{p.title}</Text>
                  <Text style={adminStyles.muted}>{`${p.quantity} قطعة`}</Text>
                </Pressable>
              ))}
            </Card>
          ) : null}

          {data.provinces.length ? (
            <Card style={{ gap: 10 }}>
              <Text style={adminStyles.title}>حسب المحافظة</Text>
              {data.provinces.slice(0, 5).map((p) => (
                <View key={p.province} style={{ gap: 4 }}>
                  <View style={adminStyles.rowBetween}>
                    <Text>{p.province}</Text>
                    <Text style={adminStyles.muted}>{`${formatIqd(p.sales)} · ${p.orders}`}</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${(p.sales / Math.max(1, data.provinces[0].sales)) * 100}%` }]} />
                  </View>
                </View>
              ))}
            </Card>
          ) : null}

          {data.low_stock.length ? (
            <Card style={{ gap: 10 }}>
              <Text style={adminStyles.title}>{`قاربت على النفاد (${data.low_stock_threshold} أو أقل)`}</Text>
              {data.low_stock.slice(0, 6).map((v) => (
                <Pressable key={v.variant_id} style={styles.line} onPress={() => router.push(`/admin/product/${v.product_id}`)}>
                  <Image source={v.thumbnail ?? undefined} style={styles.thumb} contentFit="cover" />
                  <Text style={{ flex: 1 }} numberOfLines={1}>{`${v.title} · ${v.variant}`}</Text>
                  <Text style={{ color: v.available <= 0 ? COLORS.danger : "#c2410c", fontWeight: "700" }}>
                    {v.available <= 0 ? "نفد" : String(v.available)}
                  </Text>
                </Pressable>
              ))}
            </Card>
          ) : null}
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  periods: { flexDirection: "row", gap: 6 },
  period: { paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: "#fff", borderWidth: 1, borderColor: COLORS.border, justifyContent: "center" },
  periodActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  periodText: { fontSize: 12, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  kpi: { flexBasis: "45%", flexGrow: 1, gap: 4 },
  kpiValue: { fontSize: 20, fontWeight: "700" },
  change: { fontSize: 12 },
  bars: { flexDirection: "row", alignItems: "flex-end", height: 120, gap: 2 },
  barSlot: { flex: 1, height: "100%", justifyContent: "flex-end" },
  bar: { backgroundColor: COLORS.primary, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  line: { flexDirection: "row", alignItems: "center", gap: 10 },
  rank: { width: 18, textAlign: "center", color: COLORS.muted, fontWeight: "700" },
  thumb: { width: 36, height: 36, borderRadius: 8, backgroundColor: COLORS.soft },
  track: { height: 6, borderRadius: 3, backgroundColor: COLORS.soft, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3, backgroundColor: COLORS.primary },
})
