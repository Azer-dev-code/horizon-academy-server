export type UserRole = 'admin' | 'teacher' | 'student' | 'parent';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  avatar_color: string;
  phone: string;
  bio?: string;
  headline?: string;
  location?: string;
  date_of_birth?: string;
  gender?: string;
  interests?: string;
  social_link?: string;
  has_avatar?: boolean;
  created_at?: string;
}

export interface SettingRow {
  key: string;
  value: string;
}
