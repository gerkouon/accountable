import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Dragging on the pipeline board, with the mouse in small steps (the library ignores a jump) or with the keyboard.
 *
 * The mouse helper works out where the pointer has to be from the card positions at rest, before the card is picked up:
 * the middle of the slot for the wanted index, a little above it when the card comes from another column or moves up, and a
 * little below it when it moves down. The test then checks the result, so a wrong guess fails loudly.
 */

export const card = (page: Page, id: number): Locator => page.locator(`[data-deal="${id}"]`)
export const column = (page: Page, stage: string): Locator => page.locator(`section[data-stage="${stage}"]`)
const list = (page: Page, stage: string): Locator => column(page, stage).locator('[data-rfd-droppable-id]')
/** The gap the library leaves where the card will land. It is on the page only while a card is carried. */
export const gap = (page: Page): Locator => page.locator('[data-rfd-placeholder-context-id]')

type Box = { x: number; y: number; width: number; height: number }

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('The element is not on the page')
  return box
}

/** The ids of the cards in a column, top to bottom, as they are on the page now. */
export async function idsIn(page: Page, stage: string): Promise<number[]> {
  const found = await column(page, stage).locator('[data-deal]').evaluateAll((nodes) => nodes.map((node) => Number(node.getAttribute('data-deal'))))
  return found
}

/** Presses on a card and moves a little, which picks it up. Returns where the pointer is. */
export async function lift(page: Page, id: number): Promise<{ x: number; y: number }> {
  const box = await boxOf(card(page, id))
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 6, from.y + 8, { steps: 3 })
  await page.mouse.move(from.x + 12, from.y + 14, { steps: 3 })
  await expect(gap(page)).toHaveCount(1)
  return { x: from.x + 12, y: from.y + 14 }
}

/** Where the pointer goes so the carried card lands at `index` in `stage`. Positions are read from the cards at rest. */
async function aim(page: Page, id: number, stage: string, index: number): Promise<{ x: number; y: number }> {
  const target = await boxOf(list(page, stage))
  const x = target.x + target.width / 2
  const stack = list(page, stage).locator('[data-deal]')
  const count = await stack.count()
  if (count === 0) return { x, y: target.y + 60 }

  const sameColumn = (await idsIn(page, stage)).includes(id)
  const at = await boxOf(stack.nth(Math.min(index, count - 1)))
  if (index >= count && !sameColumn) {
    // After the last card: just below it, and inside the visible part of the column.
    return { x, y: Math.min(at.y + at.height + 24, target.y + target.height - 12) }
  }
  const middle = at.y + at.height / 2
  const from = sameColumn ? (await idsIn(page, stage)).indexOf(id) : -1
  return { x, y: from !== -1 && index > from ? middle + 10 : middle - 10 }
}

/** Drags with the mouse to `index` of `stage` (counted in the column the card is dropped into) and waits for the drop to finish. */
export async function dragCard(page: Page, id: number, to: { stage: string; index: number }): Promise<void> {
  const point = await aim(page, id, to.stage, to.index)
  const start = await lift(page, id)
  await page.mouse.move(start.x, start.y + 1) // a pause for the library to measure
  await page.mouse.move(point.x, point.y, { steps: 40 })
  // The other cards slide aside while the card is carried. Let them finish before letting go.
  await page.waitForTimeout(350)
  await page.mouse.up()
  await expect(gap(page)).toHaveCount(0)
}

/** Picks a card up with Space, presses the keys one at a time, and drops it with Space. */
export async function keyboardMove(page: Page, id: number, keys: string[]): Promise<void> {
  await card(page, id).focus()
  await page.keyboard.press('Space')
  await expect(gap(page)).toHaveCount(1)
  for (const key of keys) {
    await page.keyboard.press(key)
    await page.waitForTimeout(250) // each step is animated, and a key pressed in the middle can be dropped
  }
  await page.keyboard.press('Space')
  await expect(gap(page)).toHaveCount(0)
}
