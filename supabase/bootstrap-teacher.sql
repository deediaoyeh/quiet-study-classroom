-- 先在 Supabase Authentication > Users > Add user 建立老師的 Email 與密碼。
-- 把下面的 UUID 換成剛建立的 Auth User UID；不要把 Email 或密碼填入這份檔案。
-- 只在 Supabase SQL Editor 執行，完成後不需要再次執行。
INSERT INTO public.qs_profiles(id,username,name,role,must_change)
VALUES('00000000-0000-0000-0000-000000000000','teacher01','老師','teacher',false);
