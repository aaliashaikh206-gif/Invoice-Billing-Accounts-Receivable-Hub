"""Initial PostgreSQL schema. Frozen SQL generated from the initial ORM metadata."""
from alembic import op

revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
CREATE SEQUENCE invoice_number_seq START WITH 421
""")

    op.execute("""
CREATE SEQUENCE credit_note_number_seq START WITH 13
""")

    op.execute("""
CREATE TABLE clients (
	id VARCHAR(36) NOT NULL, 
	name VARCHAR(160) NOT NULL, 
	company VARCHAR(200) NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	phone VARCHAR(50) NOT NULL, 
	billing_address TEXT NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (email)
)
""")

    op.execute("""
CREATE TABLE company_settings (
	id INTEGER NOT NULL, 
	company_name VARCHAR(200) NOT NULL, 
	tax_id VARCHAR(100) NOT NULL, 
	address TEXT NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	phone VARCHAR(50) NOT NULL, 
	invoice_prefix VARCHAR(30) NOT NULL, 
	default_tax_rate NUMERIC(5, 2) NOT NULL, 
	default_payment_terms_days INTEGER NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_settings_singleton CHECK (id = 1), 
	CONSTRAINT ck_settings_tax CHECK (default_tax_rate BETWEEN 0 AND 100)
)
""")

    op.execute("""
CREATE TABLE users (
	id VARCHAR(36) NOT NULL, 
	full_name VARCHAR(160) NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	password_hash TEXT NOT NULL, 
	company VARCHAR(200) NOT NULL, 
	role VARCHAR(16) NOT NULL, 
	client_id VARCHAR(36), 
	active BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_user_role CHECK (role IN ('admin','manager','user')), 
	CONSTRAINT ck_user_client CHECK ((role = 'user' AND client_id IS NOT NULL) OR (role <> 'user' AND client_id IS NULL)), 
	UNIQUE (email), 
	FOREIGN KEY(client_id) REFERENCES clients (id) ON DELETE RESTRICT
)
""")

    op.execute("""
CREATE INDEX ix_users_client_id ON users (client_id)
""")

    op.execute("""
CREATE TABLE invoices (
	id VARCHAR(36) NOT NULL, 
	invoice_number VARCHAR(80) NOT NULL, 
	client_id VARCHAR(36) NOT NULL, 
	issue_date DATE NOT NULL, 
	due_date DATE NOT NULL, 
	discount_type VARCHAR(10) NOT NULL, 
	discount_value NUMERIC(16, 2) NOT NULL, 
	tax_rate NUMERIC(5, 2) NOT NULL, 
	subtotal NUMERIC(16, 2) NOT NULL, 
	discount_amount NUMERIC(16, 2) NOT NULL, 
	tax_amount NUMERIC(16, 2) NOT NULL, 
	total NUMERIC(16, 2) NOT NULL, 
	status VARCHAR(10) NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	notes TEXT NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_invoice_status CHECK (status IN ('Draft','Sent')), 
	CONSTRAINT ck_invoice_dates CHECK (due_date >= issue_date), 
	CONSTRAINT ck_invoice_discount CHECK (discount_type IN ('percent','flat') AND discount_value >= 0 AND (discount_type <> 'percent' OR discount_value <= 100)), 
	CONSTRAINT ck_invoice_amounts CHECK (tax_rate BETWEEN 0 AND 100 AND total >= 0 AND discount_amount <= subtotal), 
	UNIQUE (invoice_number), 
	FOREIGN KEY(client_id) REFERENCES clients (id) ON DELETE RESTRICT
)
""")

    op.execute("""
CREATE INDEX ix_invoices_due_date ON invoices (due_date)
""")

    op.execute("""
CREATE INDEX ix_invoices_client_id ON invoices (client_id)
""")

    op.execute("""
CREATE INDEX ix_invoices_issue_date ON invoices (issue_date)
""")

    op.execute("""
CREATE TABLE auth_sessions (
	token_hash VARCHAR(64) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (token_hash), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
)
""")

    op.execute("""
CREATE INDEX ix_auth_sessions_expires_at ON auth_sessions (expires_at)
""")

    op.execute("""
CREATE INDEX ix_auth_sessions_user_id ON auth_sessions (user_id)
""")

    op.execute("""
CREATE TABLE invoice_items (
	id VARCHAR(36) NOT NULL, 
	invoice_id VARCHAR(36) NOT NULL, 
	position INTEGER NOT NULL, 
	name VARCHAR(200) NOT NULL, 
	quantity NUMERIC(10, 3) NOT NULL, 
	unit_price NUMERIC(16, 2) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_item_amount CHECK (quantity > 0 AND unit_price >= 0), 
	CONSTRAINT uq_item_position UNIQUE (invoice_id, position), 
	FOREIGN KEY(invoice_id) REFERENCES invoices (id) ON DELETE CASCADE
)
""")

    op.execute("""
CREATE INDEX ix_invoice_items_invoice_id ON invoice_items (invoice_id)
""")

    op.execute("""
CREATE TABLE payments (
	id VARCHAR(36) NOT NULL, 
	invoice_id VARCHAR(36) NOT NULL, 
	amount NUMERIC(16, 2) NOT NULL, 
	payment_date DATE NOT NULL, 
	method VARCHAR(60) NOT NULL, 
	reference VARCHAR(120) NOT NULL, 
	notes TEXT NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_payment_amount CHECK (amount > 0), 
	CONSTRAINT ck_payment_status CHECK (status IN ('Pending','Confirmed','Rejected')), 
	CONSTRAINT uq_payment_reference UNIQUE (invoice_id, reference), 
	FOREIGN KEY(invoice_id) REFERENCES invoices (id) ON DELETE RESTRICT
)
""")

    op.execute("""
CREATE INDEX ix_payments_payment_date ON payments (payment_date)
""")

    op.execute("""
CREATE INDEX ix_payments_invoice_id ON payments (invoice_id)
""")

    op.execute("""
CREATE TABLE credit_notes (
	id VARCHAR(36) NOT NULL, 
	credit_note_number VARCHAR(80) NOT NULL, 
	invoice_id VARCHAR(36) NOT NULL, 
	date DATE NOT NULL, 
	amount NUMERIC(16, 2) NOT NULL, 
	reason TEXT NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	applied_date DATE, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_credit_amount CHECK (amount > 0), 
	CONSTRAINT ck_credit_status CHECK (status IN ('Issued','Applied')), 
	UNIQUE (credit_note_number), 
	FOREIGN KEY(invoice_id) REFERENCES invoices (id) ON DELETE RESTRICT
)
""")

    op.execute("""
CREATE INDEX ix_credit_notes_invoice_id ON credit_notes (invoice_id)
""")

    op.execute("""
CREATE TABLE reminders (
	id VARCHAR(36) NOT NULL, 
	invoice_id VARCHAR(36) NOT NULL, 
	reminder_date DATE NOT NULL, 
	channel VARCHAR(30) NOT NULL, 
	note TEXT NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_reminder_status CHECK (status IN ('Pending','Sent','Completed')), 
	FOREIGN KEY(invoice_id) REFERENCES invoices (id) ON DELETE RESTRICT
)
""")

    op.execute("""
CREATE INDEX ix_reminders_invoice_id ON reminders (invoice_id)
""")

    op.execute("""
CREATE INDEX ix_reminders_reminder_date ON reminders (reminder_date)
""")

    op.execute("""
CREATE TABLE audit_logs (
	id VARCHAR(36) NOT NULL, 
	actor_id VARCHAR(36) NOT NULL, 
	action VARCHAR(80) NOT NULL, 
	entity_id VARCHAR(36) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(actor_id) REFERENCES users (id) ON DELETE RESTRICT
)
""")

    op.execute("""
CREATE INDEX ix_audit_logs_actor_id ON audit_logs (actor_id)
""")

    op.execute("""
INSERT INTO company_settings (id,company_name,tax_id,address,email,phone,invoice_prefix,default_tax_rate,default_payment_terms_days,currency) VALUES (1,'Qwerty Nova','','','billing@qwertynova.io','','INV-',18,15,'USD')
""")


def downgrade():
    op.execute("""
DROP TABLE audit_logs
""")

    op.execute("""
DROP TABLE reminders
""")

    op.execute("""
DROP TABLE credit_notes
""")

    op.execute("""
DROP TABLE payments
""")

    op.execute("""
DROP TABLE invoice_items
""")

    op.execute("""
DROP TABLE auth_sessions
""")

    op.execute("""
DROP TABLE invoices
""")

    op.execute("""
DROP TABLE users
""")

    op.execute("""
DROP TABLE company_settings
""")

    op.execute("""
DROP TABLE clients
""")

    op.execute("""
DROP SEQUENCE invoice_number_seq
""")

    op.execute("""
DROP SEQUENCE credit_note_number_seq
""")


