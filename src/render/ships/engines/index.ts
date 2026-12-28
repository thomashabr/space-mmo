import type { EngineId } from '../../../sim/types.ts'
import { mistral } from './mistral.ts'
import type { EngineModel } from './model.ts'
import { monsoon } from './monsoon.ts'
import { solarwind } from './solarwind.ts'
import { tradewind } from './tradewind.ts'
import { whirlwind } from './whirlwind.ts'

export const ENGINE_MODELS: Record<EngineId, EngineModel> = { tradewind, whirlwind, monsoon, mistral, solarwind }
