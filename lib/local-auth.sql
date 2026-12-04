create table dev_credentials(user_id uuid primary key references profiles, password_hash text not null, verified boolean not null default false);
create table dev_sessions(token_hash text primary key, user_id uuid not null references profiles, expires_at timestamptz not null);
create table dev_tokens(token_hash text primary key, user_id uuid not null references profiles, purpose text not null, expires_at timestamptz not null);
