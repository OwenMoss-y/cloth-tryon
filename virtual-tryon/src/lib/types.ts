export interface User {
  id: string;
  username: string;
  credits: number;
  created_at: Date;
}

export interface GenerationHistory {
  id: string;
  user_id: string;
  request_id: string;
  user_image: string;
  product_image: string;
  result_image: string;
  rating: number | null;
  created_at: Date;
}

export interface SessionUser {
  id: string;
  username: string;
  credits: number;
}
