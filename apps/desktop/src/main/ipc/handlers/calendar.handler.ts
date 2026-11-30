import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import { calendarListRequestSchema, calendarListResponseSchema } from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { CalendarService } from '../../services/calendar/calendar-service'

export function registerCalendarHandlers(ipcMain: IpcMain, calendar: CalendarService): void {
  handleValidated(ipcMain, IPC_CHANNELS.calendar.list, calendarListRequestSchema, calendarListResponseSchema, async (req) => {
    return calendar.list(req)
  })
}
