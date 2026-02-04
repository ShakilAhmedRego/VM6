# VerifiedMeasure VM5

## Deploy

1. **Supabase**: Create new project, run DATABASE_SETUP.sql
2. **Supabase Auth**: Go to Authentication > Providers > Email > Turn OFF "Confirm email"
3. **GitHub**: Upload all files to your repo
4. **Vercel**: Import repo, add env vars:
   - NEXT_PUBLIC_SUPABASE_URL
   - NEXT_PUBLIC_SUPABASE_ANON_KEY

## Make Admin

```sql
UPDATE user_profiles SET role = 'admin', credits = 999 WHERE email = 'your@email.com';
```

## Features
- Email + Password auth (no magic links)
- 10 credits on signup
- Lead browser with filters
- CSV download
- Admin: user management, credit grants, CSV upload
