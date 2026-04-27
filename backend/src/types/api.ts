export interface DefaultResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function ok<T>(data: T, message: string): DefaultResponse<T> {
  return { success: true, message, data };
}

export function fail(message: string): DefaultResponse<null> {
  return { success: false, message, data: null };
}
