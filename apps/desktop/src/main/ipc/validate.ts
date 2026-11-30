import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { sanitizeIpcError } from './sanitize-error'

export function handleValidated<TReq, TRes>(
  ipcMain: IpcMain,
  channel: string,
  requestSchema: z.ZodType<TReq>,
  responseSchema: z.ZodType<TRes>,
  handler: (request: TReq, event: IpcMainInvokeEvent) => Promise<TRes> | TRes
): void {
  ipcMain.handle(channel, async (event, request: unknown) => {
    try {
      const parsedRequest = requestSchema.parse(request)
      const result = await handler(parsedRequest, event)
      return responseSchema.parse(result)
    } catch (err) {
      throw sanitizeIpcError(err)
    }
  })
}
