export interface DiaryEntry {
  id: number
  entryDate: string
  title: string
  content: string
  createdAt: string
  updatedAt: string
}

export interface DiaryPageData {
  entries: DiaryEntry[]
}

export interface CreateDiaryEntryInput {
  entryDate: string
  title: string
  content: string
}

export interface UpdateDiaryEntryInput extends CreateDiaryEntryInput {
  id: number
}

export interface DeleteDiaryEntryInput {
  id: number
}
