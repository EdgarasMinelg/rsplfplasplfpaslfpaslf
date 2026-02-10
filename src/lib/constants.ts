// 🔍 search-term:  CLEANING_CODES   (add just under any other exported constants)
export const CLEANING_CODES = [
  'VOIDCLEAN', '460009', '460507', '460012', '460010', '460011', '460511',
] as const;

export type CleaningStatus =
  | 'B/W In Progress'
  | 'To Be Cleaned'
  | 'To Be Cleaned (B/W)'
  | 'Cleaning In Progress'
  | 'Cleaned';
