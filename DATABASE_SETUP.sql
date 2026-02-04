-- VM5 COMPLETE DATABASE SETUP
-- Run this ENTIRE script in Supabase SQL Editor

CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT,
  company TEXT,
  credits INTEGER DEFAULT 10,
  role TEXT DEFAULT 'client' CHECK (role IN ('client', 'admin')),
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id TEXT UNIQUE,
  company_name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  industry TEXT,
  location TEXT,
  company_size TEXT,
  revenue_range TEXT,
  capital_need TEXT,
  is_premium BOOLEAN DEFAULT false,
  max_downloads INTEGER DEFAULT 3,
  download_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE download_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES leads(id) ON DELETE CASCADE,
  downloaded_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, lead_id)
);

CREATE TABLE credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  type TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE download_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_read_own" ON user_profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "users_update_own" ON user_profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "allow_insert" ON user_profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "admins_read_all" ON user_profiles FOR SELECT USING (EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin'));
CREATE POLICY "admins_update_all" ON user_profiles FOR UPDATE USING (EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin'));

CREATE POLICY "anyone_read_leads" ON leads FOR SELECT USING (true);
CREATE POLICY "admins_insert_leads" ON leads FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin'));
CREATE POLICY "admins_update_leads" ON leads FOR UPDATE USING (EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin'));
CREATE POLICY "admins_delete_leads" ON leads FOR DELETE USING (EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin'));

CREATE POLICY "users_read_own_downloads" ON download_history FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "users_insert_downloads" ON download_history FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "admins_read_all_downloads" ON download_history FOR SELECT USING (EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin'));

CREATE POLICY "users_read_own_tx" ON credit_transactions FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "allow_insert_tx" ON credit_transactions FOR INSERT WITH CHECK (true);
CREATE POLICY "admins_read_all_tx" ON credit_transactions FOR SELECT USING (EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin'));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, credits, role, status)
  VALUES (NEW.id, NEW.email, 10, 'client', 'active');
  INSERT INTO public.credit_transactions (user_id, amount, type, description)
  VALUES (NEW.id, 10, 'signup_bonus', 'Welcome bonus');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.purchase_lead(p_lead_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id UUID;
  v_credits INTEGER;
  v_already BOOLEAN;
  v_count INTEGER;
  v_max INTEGER;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Not authenticated'); END IF;
  SELECT download_count, max_downloads INTO v_count, v_max FROM leads WHERE id = p_lead_id;
  SELECT EXISTS(SELECT 1 FROM download_history WHERE user_id = v_user_id AND lead_id = p_lead_id) INTO v_already;
  IF v_already THEN RETURN jsonb_build_object('success', true, 'charged', false); END IF;
  IF v_count >= v_max THEN RETURN jsonb_build_object('success', false, 'error', 'Lead unavailable'); END IF;
  SELECT credits INTO v_credits FROM user_profiles WHERE id = v_user_id;
  IF v_credits < 1 THEN RETURN jsonb_build_object('success', false, 'error', 'Insufficient credits'); END IF;
  UPDATE user_profiles SET credits = credits - 1 WHERE id = v_user_id;
  INSERT INTO download_history (user_id, lead_id) VALUES (v_user_id, p_lead_id);
  UPDATE leads SET download_count = download_count + 1 WHERE id = p_lead_id;
  INSERT INTO credit_transactions (user_id, amount, type, description) VALUES (v_user_id, -1, 'purchase', 'Lead download');
  RETURN jsonb_build_object('success', true, 'charged', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_grant_credits(p_target_user_id UUID, p_amount INTEGER, p_description TEXT DEFAULT 'Admin grant')
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;
  UPDATE user_profiles SET credits = credits + p_amount WHERE id = p_target_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description) VALUES (p_target_user_id, p_amount, 'grant', p_description);
  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

INSERT INTO leads (lead_id, company_name, contact_name, email, phone, industry, location, company_size, revenue_range, capital_need, max_downloads)
SELECT 'VM-' || LPAD(n::TEXT, 5, '0'), 'Company ' || n, 'Contact ' || n, 'contact' || n || '@example.com', '+1-555-' || LPAD(n::TEXT, 4, '0'),
  CASE (n % 5) WHEN 0 THEN 'SaaS' WHEN 1 THEN 'Consumer' WHEN 2 THEN 'Healthcare' WHEN 3 THEN 'Fintech' ELSE 'Manufacturing' END,
  CASE (n % 6) WHEN 0 THEN 'CA' WHEN 1 THEN 'TX' WHEN 2 THEN 'NY' WHEN 3 THEN 'FL' WHEN 4 THEN 'WA' ELSE 'IL' END,
  CASE (n % 4) WHEN 0 THEN '1-10' WHEN 1 THEN '11-50' WHEN 2 THEN '51-200' ELSE '200+' END,
  CASE (n % 3) WHEN 0 THEN '$1M-$5M' WHEN 1 THEN '$5M-$10M' ELSE '$10M+' END,
  CASE (n % 4) WHEN 0 THEN '$100K-$500K' WHEN 1 THEN '$500K-$1M' WHEN 2 THEN '$1M-$5M' ELSE '$5M+' END, 3
FROM generate_series(1, 250) AS n;
