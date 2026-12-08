# NGYAMSO website

A responsive starter website for NGYAMSO, a door-to-door repair and maintenance service in Thimphu, Bhutan.

## Included

- Public landing page and service catalogue
- Customer sign-up and login (Supabase Auth)
- Customer dashboard and booking history
- Service request form with multiple photo uploads
- Browser GPS location permission and manual address
- Bank transfer RRNO and screenshot submission
- Admin booking list and booking status updates
- Private Supabase storage bucket and row-level security policies

## 1. Create your Supabase backend

1. Go to https://supabase.com and create a project.
2. Open **SQL Editor** in your Supabase project.
3. Open `supabase-schema.sql` from this repository, copy all of it and run it in SQL Editor.
4. Open **Project Settings > API**. Copy the Project URL and anon/public key.
5. Open `config.js`. Replace the placeholders:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `BANK_NAME`
   - `BANK_ACCOUNT_NUMBER`
6. Never paste a Supabase `service_role` key into website code. Only the anon/public key belongs in `config.js`.

## 2. Set up the administrator

1. Register a normal account through your website.
2. In Supabase, open **Authentication > Users** and copy your account UUID.
3. In SQL Editor, run this command with your own UUID:

```sql
update public.profiles
set role = 'admin'
where id = 'YOUR-USER-UUID';
```

4. Log out and log in again. The Admin panel should appear.

Do not give administrator access to ordinary customers.

## 3. Run locally

Because the site uses JavaScript modules, open it through a local web server instead of double-clicking `index.html`.

With Python installed, run this command inside the project folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

GPS generally requires HTTPS or localhost and the visitor's permission.

## 4. Publish with GitHub Pages

1. Create a GitHub account at https://github.com if you do not already have one.
2. Create a new public repository, for example `ngyamso-website`.
3. Upload all project files and folders to the repository root.
4. Open **Settings > Pages**.
5. Under **Build and deployment**, select **Deploy from a branch**.
6. Select branch `main` and folder `/ (root)`, then Save.
7. Wait for GitHub Pages to publish the website. It will show the website URL in the Pages settings.

If you change files later, commit and push the updates to GitHub.

## 5. Important configuration and launch checks

- Replace the placeholder bank name and account number with the verified business details.
- Confirm the bank account belongs to NGYAMSO before accepting transfers.
- Add your GitHub Pages website URL to Supabase **Authentication > URL Configuration > Site URL** and add it to **Redirect URLs**.
- For sign-up email confirmation, configure Supabase email settings and test the confirmation link.
- Test customer registration, login, booking, photo uploads, GPS permission, payment evidence and admin verification.
- The site collects RRNO and transaction screenshots. It does not connect to a bank or automatically verify transfers. An administrator must check each transfer.
- The current admin panel is a starter tool. It lists requests and updates booking status. Add a dedicated review screen and signed image previews before production use.
- Keep customer information and payment screenshots private. The storage bucket is private and protected by policies in the SQL file.
- Do not ask customers to submit bank PINs, passwords or OTPs.

## 6. Current limitations / next development steps

This is a functional starter project, not a complete dispatch or accounting system. Before commercial launch, consider adding:
- Admin view for private booking photos and payment screenshots using time-limited signed URLs.
- Payment verification controls that update payment records and booking status together.
- Technician accounts and job assignment.
- Email/SMS notifications.
- Quote approval and final balance tracking.
- Privacy policy, terms, cancellation policy and data retention rules.
- Rate limiting, spam protection and backups.

Contact: 17437081  
Location: Thimphu, Bhutan
