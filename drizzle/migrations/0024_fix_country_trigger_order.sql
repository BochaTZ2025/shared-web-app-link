DROP TRIGGER IF EXISTS on_auth_user_country ON auth.users;
CREATE TRIGGER on_auth_user_zz_country AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.set_signup_country();