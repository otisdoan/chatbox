# Hướng dẫn thiết lập Supabase Database

## Bước 1: Tạo Supabase Project

1. Truy cập [supabase.com](https://supabase.com) và đăng nhập
2. Tạo project mới
3. Lấy URL và anon key từ Settings > API
4. Cập nhật file `.env.local` với thông tin này

## Bước 2: Tạo Database Schema

Chạy các SQL commands sau trong Supabase SQL Editor:

### 1. Tạo bảng profiles

```sql
CREATE TABLE profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE,
  username TEXT UNIQUE,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  PRIMARY KEY (id)
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public profiles are viewable by everyone." ON profiles
  FOR SELECT USING (true);

CREATE POLICY "Users can insert their own profile." ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile." ON profiles
  FOR UPDATE USING (auth.uid() = id);
```

### 2. Tạo bảng rooms

```sql
CREATE TABLE rooms (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  created_by UUID REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Rooms are viewable by everyone." ON rooms
  FOR SELECT USING (true);

CREATE POLICY "Users can create rooms." ON rooms
  FOR INSERT WITH CHECK (auth.uid() = created_by);
```

### 3. Tạo bảng messages

```sql
CREATE TABLE messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Messages are viewable by everyone." ON messages
  FOR SELECT USING (true);

CREATE POLICY "Users can insert messages." ON messages
  FOR INSERT WITH CHECK (auth.uid() = user_id);
```

### 4. Tạo function để tự động tạo profile khi user đăng ký

Chạy file `setup-profile-function.sql` hoặc copy nội dung sau:

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name, avatar_url)
  VALUES (
    new.id,
    new.raw_user_meta_data->>'username',
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url'
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
```

## Bước 3: Cấu hình Realtime

1. Vào Settings > API
2. Bật Realtime cho các bảng: `rooms`, `messages`, `profiles`

## Bước 4: Cập nhật .env.local

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

## Bước 5: Chạy ứng dụng

```bash
npm run dev
```

Truy cập http://localhost:3001 để sử dụng ứng dụng chat!

## ✅ Kiểm tra

1. Đăng ký tài khoản mới
2. Tạo phòng chat
3. Gửi tin nhắn real-time
4. Kiểm tra tin nhắn hiển thị đúng với username
