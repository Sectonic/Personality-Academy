import { chartOf, modalityOf, ORDERS, type TypeSpec } from '../ops'
import { allTypes } from '../codec'

// PA's legacy scoring rules. Each string orders the contributions of one coin,
// from smallest to largest. Reversed axes mirror the within-group ordering.
function index(order: string, key: string) {
  const n = order.split(' ').indexOf(key)
  if (n < 0) throw Error('Unknown trait input ' + key)
  return n
}
const polarity = {
  MM: 'mTmS mSmT mSmF mFmS mTfN mFfN mSfT mSfF fNmT fNmF fTmS fFmS fNfT fNfF fTfN fFfN',
  MF: 'mSmT mTmS mSmF mFmS mSfT mSfF fTmS fFmS mTfN mFfN fNmT fNmF fTfN fNfT fNfF fFfN',
  FM: 'mTmN mNmT mFmN mNmF mTfS mFfS fSmT fSmF fTmN fFmN mNfT mNfF fTfS fSfT fSfF fFfS',
  FF: 'mNmT mTmN mNmF mFmN mNfT mNfF fTmN fFmN mTfS mFfS fSmT fSmF fTfS fSfT fSfF fFfS',
}
const activation = {
  C: 'CPB CSB CPS BPS CSP BSP BPC BSC',
  B: 'BSC BPC BSP CSP BPS CPS CSB CPB',
  P: 'BPS CPS BPC BSC CPB CSB BSP CSP',
  S: 'CSP BSP CSB CPB BSC BPC CPS BPS',
}
export function rank(t: TypeSpec) {
  const {
    saviors: [a, b],
    mod,
    order,
  } = t
  const lead = 'NS'.includes(a[0]) ? 'O' : 'D'
  const [o, d] = lead === 'O' ? [a, b] : [b, a]
  const ne = o === 'Si' || o === 'Ne'
  const te = d === 'Fi' || d === 'Te'
  const { sides } = chartOf(t)
  const blast = sides.find((s) => s.animal === 'B')!.mods
  const play = sides.find((s) => s.animal === 'P')!.mods
  const mm = sides.find((s) => s.mods === 'MM')!.animal
  const code = t.saviors.map((f) => modalityOf(f, mod).toLowerCase() + f[0]).join('')
  const top = order.slice(0, 2)
  const pair = (top.includes('C') ? 'C' : 'B') + (top.includes('P') ? 'P' : 'S') + order[3]
  const n =
    4 *
      Math.floor(index('SCPB CPSB BPCS PCSB SCBP CPBS BPSC PCBS SBCP CSPB BSCP PBCS SBPC CSBP BSPC PBSC', order) / 2) +
    index('FF FM MF MM', blast)
  const f =
    4 *
      Math.floor(index('CPBS PBCS SBPC BPCS CPSB PBSC SBCP PCBS CSPB BPSC SCPB BSPC CSBP PCSB SCBP BSCP', order) / 2) +
    index('MM FM MF FF', play)
  return [
    1 +
      32 * (15 - ORDERS.findIndex((o) => o === order)) +
      8 * index('MM MF FM FF', mod) +
      index('TS TN ST SF NT NF FS FN', a[0] + b[0]),
    1 +
      32 * index('CPSB PCSB CPBS PCBS CSPB PBCS SCPB BPCS CSBP PBSC SCBP BPSC SBCP BSCP SBPC BSPC', order) +
      8 * index('FF FM MF MM', blast) +
      index('OST DST OSF DSF DNT ONT DNF ONF', lead + (ne ? 'N' : 'S') + (te ? 'F' : 'T')),
    1 + 32 * index('NO ND SD SO', o[0] + lead) + (ne ? n : 31 - n),
    1 + 32 * index('TD TO FO FD', d[0] + lead) + (te ? f : 31 - f),
    1 + 128 * index('MM MF FM FF', mod) + 8 * index(polarity[mod], code) + index(activation[mm], pair),
  ]
}
export default Object.fromEntries([...allTypes()].map(([key, type]) => [key, rank(type)]))
