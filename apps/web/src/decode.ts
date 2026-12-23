import type { ParsedType } from './contracts'
import { ANIMALS, demonOf, fullCode, modalityOf, orderCode, stackOf } from './ops'
import type { Fn } from './ops'

// Everything a complete code settles, worked out rather than recalled. The assistant reads this
// instead of deriving slots and Animals in its head.
export function decodeType(type: ParsedType) {
  const [lead, second] = type.saviors
  // Slots 1 and 4 share an axis, and so do 2 and 3. A Jumper's second Savior has the lead's charge and
  // sits in slot 3. The four functions keep the same order either way.
  const jumper = lead[1] === second[1]
  const functions: readonly [Fn, Fn, Fn, Fn] = jumper
    ? [lead, demonOf(second), second, demonOf(lead)]
    : [lead, second, demonOf(second), demonOf(lead)]
  const stack = stackOf(type)
  const last = stack[3]
  // Every function is in two Animals, so those in the last one are left with a single activation in the first three.
  const single = functions.filter((fn) => fn === last.observer || fn === last.decider)
  const double = functions.filter((fn) => !single.includes(fn))
  const glassLizard = single.includes(lead)
  const slot4 = functions[3]
  const activation = (fn: Fn) => (single.includes(fn) ? ('single' as const) : ('double' as const))
  return {
    code: fullCode(type),
    slots: functions.map((fn, i) => ({
      slot: i + 1,
      function: fn,
      role: type.saviors.includes(fn) ? ('Savior' as const) : ('Demon' as const),
      activation: activation(fn),
      modality: modalityOf(fn, type.mod),
    })),
    stack: jumper ? ('Jumper' as const) : ('Standard' as const),
    animals: stack.map(({ animal, observer, decider }, i) => ({ position: i + 1, animal: ANIMALS[animal].name, functions: `${observer}+${decider}` })),
    animalOrder: orderCode(type.order),
    firstAnimal: ANIMALS[stack[0].animal].name,
    lastAnimal: ANIMALS[last.animal].name,
    // The kind that has both its Animals in the first three dominates.
    dominance: ANIMALS[last.animal].kind === 'Info' ? ('Energy' as const) : ('Info' as const),
    singleActivated: single,
    doubleActivated: double,
    glassLizard: {
      is: glassLizard,
      why: `${glassLizard ? 'Yes' : 'No'}: lead Savior ${lead} (slot 1) is ${activation(lead)} activated and its Demon ${slot4} (slot 4) is ${activation(slot4)} activated. A Glass Lizard needs a single activated lead and a double activated slot 4.`,
    },
  }
}
