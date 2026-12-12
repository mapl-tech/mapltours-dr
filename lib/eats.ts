import type { FoodStop } from './cart'

export interface Eat extends Omit<FoodStop, 'afterId'> {
  description: string
}

/**
 * Food stops the day builder can add between tours. None yet for the
 * Dominican Republic: MAPL Tours Jamaica's list is of Jamaican restaurants
 * verified on the ground, and this one needs the same care (each a real,
 * operating place, checked against current listings) before a guest is
 * sent to it.
 */
export const EATS: Eat[] = []
