import { apiUrl } from "./constants";

const baseUrl = apiUrl.replace(/\/$/, '');

export interface SubjectItem {
    id: number
    slug: string
    name: string
    description: string | null
}

export interface CategoryItem {
  id: number;
  number: number;
  name: string;
  description: string | null;
  maxPoints: number;
}

export async function getSubjects(): Promise<SubjectItem[]> {
  const res = await fetch(`${baseUrl}/subjects`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) return [];
  return res.json();
}

export async function getSubjectCategories(slug: string): Promise<CategoryItem[]> {
  const res = await fetch(`${baseUrl}/subjects/${encodeURIComponent(slug)}/categories`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Не удалось загрузить номера КИМ (${res.status})`);
  }
  return res.json();
}