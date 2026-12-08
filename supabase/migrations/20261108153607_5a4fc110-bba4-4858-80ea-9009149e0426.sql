INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'admin'::public.app_role
FROM auth.users u
JOIN public.profiles p ON p.id = u.id
WHERE u.id = '75a16e50-363e-4ef3-a687-cb6b987abfcc'::uuid
  AND p.phone = '0725536001'
ON CONFLICT (user_id, role) DO NOTHING;