import { z } from 'zod'
import { ARROW_HEADS, BOARD_COLORS, SHAPE_KINDS } from '@/db/schema'

// The shape of board items and arrows, checked wherever they come in from outside: a backup file (project-file.ts)
// and the clipboard (board/clipboard.ts). One definition, so the two can't drift apart.

const nodeBase = {
  id: z.string().min(1),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
}

export const cardViewSchema = z.enum(['full', 'cover', 'title'])

/** A colour this version doesn't know (from a newer one, or a damaged file) is dropped rather than failing the import */
const colorSchema = z.enum(BOARD_COLORS)

export const boardNodeSchema = z.discriminatedUnion('type', [
  z.object({
    ...nodeBase,
    type: z.literal('note'),
    noteId: z.string(),
    view: cardViewSchema.optional(),
    restoreHeight: z.number().optional(),
  }),
  z.object({ ...nodeBase, type: z.literal('text'), text: z.string(), size: z.enum(['s', 'm', 'l']) }),
  z.object({
    ...nodeBase,
    type: z.literal('image'),
    assetId: z.string(),
    alt: z.string().optional(),
    style: z.enum(['plain', 'polaroid']).optional(),
  }),
  z.object({ ...nodeBase, type: z.literal('sticky'), text: z.string(), color: colorSchema.catch('butter') }),
  z.object({ ...nodeBase, type: z.literal('frame'), title: z.string(), color: colorSchema.optional().catch(undefined) }),
  // A shape this version doesn't know becomes a rectangle rather than failing the import
  z.object({
    ...nodeBase,
    type: z.literal('shape'),
    shape: z.enum(SHAPE_KINDS).catch('rectangle'),
    text: z.string().catch(''),
    color: colorSchema.optional().catch(undefined),
  }),
  z.object({
    ...nodeBase,
    type: z.literal('class'),
    name: z.string().catch(''),
    attributes: z.string().catch(''),
    methods: z.string().catch(''),
    color: colorSchema.optional().catch(undefined),
  }),
])

/** An arrow end this version doesn't know is dropped (the default end is drawn) */
const headSchema = z.enum(ARROW_HEADS).optional().catch(undefined)

export const boardEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string(),
  target: z.string(),
  label: z.string().optional(),
  shape: z.enum(['straight', 'curved']).optional().catch(undefined),
  head: headSchema,
  tail: headSchema,
  line: z.enum(['solid', 'dashed', 'dotted']).optional().catch(undefined),
  sourceLabel: z.string().optional().catch(undefined),
  targetLabel: z.string().optional().catch(undefined),
})
