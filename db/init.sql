CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE customers (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL
);

CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  descripcion TEXT,
  precio NUMERIC(10,2) NOT NULL,
  stock INT NOT NULL DEFAULT 0
);

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id),
  estado TEXT NOT NULL CHECK (estado IN ('pendiente','pagado','enviado','entregado','cancelado')),
  total NUMERIC(10,2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE order_items (
  order_id INT REFERENCES orders(id),
  product_id INT REFERENCES products(id),
  cantidad INT NOT NULL CHECK (cantidad > 0),
  PRIMARY KEY (order_id, product_id)
);

CREATE TABLE tickets (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id),
  asunto TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'abierto',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE conversations (
  id SERIAL PRIMARY KEY,
  customer_id INT REFERENCES customers(id),
  escalada BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE messages (
  id SERIAL PRIMARY KEY,
  conversation_id INT NOT NULL REFERENCES conversations(id),
  rol TEXT NOT NULL,
  contenido TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Datos de prueba
INSERT INTO customers (nombre, email) VALUES
  ('Ana Gómez', 'ana@example.com'),
  ('Luis Pérez', 'luis@example.com');

INSERT INTO products (nombre, descripcion, precio, stock) VALUES
  ('Audífonos Bluetooth', 'Inalámbricos, 20h de batería', 59.90, 15),
  ('Teclado mecánico', 'Switches rojos, retroiluminado', 89.00, 0),
  ('Mouse ergonómico', 'Inalámbrico, 6 botones', 34.50, 40);

INSERT INTO orders (customer_id, estado, total) VALUES
  (1, 'enviado', 94.40),
  (2, 'pendiente', 89.00);

INSERT INTO order_items VALUES (1, 1, 1), (1, 3, 1), (2, 2, 1);

CREATE TABLE knowledge_chunks (
  id SERIAL PRIMARY KEY,
  documento TEXT NOT NULL,
  chunk_index INT NOT NULL DEFAULT 0,
  contenido TEXT NOT NULL,
  embedding vector(768) NOT NULL
);

CREATE INDEX knowledge_chunks_embedding_idx
  ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE tickets (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id),
  asunto TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'abierto',
  created_at TIMESTAMPTZ DEFAULT now()
);