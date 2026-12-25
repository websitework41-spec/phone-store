---
name: hamza-store-manager
description: Manage products on Hamza Phone Store (add from PriceOye or description, edit prices/details, restock, mark out of stock, or delete) using the store's Manager API.
---

# Hamza Phone Store — Manager Skill

Use this skill whenever the user asks to **add**, **edit**, **update price**, **restock**, **mark out of stock**, or **delete** a product on **Hamza Phone Store** (`https://hamzaphone.store`).

## Authentication

- API Base URL: `https://hamzaphone.store/api/admin/products`
- Read the Manager API token from the environment variable `HAMZA_STORE_API_TOKEN`.
- If `HAMZA_STORE_API_TOKEN` is not set, ask the user for their **Store Manager API Token** (do not guess it).
- Include this header on all `POST`, `PUT`, `PATCH`, and `DELETE` requests:
  ```
  Authorization: Bearer <HAMZA_STORE_API_TOKEN>
  Content-Type: application/json
  ```

## Workflows

### 1. Find / Inspect Existing Products
Fetch the catalog to find a product's `id`, `slug`, variants, and colors before editing, restocking, or deleting:
```bash
curl -s "https://hamzaphone.store/api/admin/products"
```
Filter the JSON response locally by `name`, `brand`, or `slug`.

### 2. Add a New Product (e.g. from a PriceOye link or prompt)
1. If the user provides a product URL (such as `https://priceoye.pk/...`), fetch or browse the page to extract:
   - Exact product `name` and `brand`
   - Available RAM/Storage `variants` and PKR prices (`pricePKR`)
   - Available `colors` (name, approximate hex, and WebP/JPG `image` URL)
   - Hardware `specs`: display, processor, camera (front & back), battery, OS, connectivity/network
   - Warranty & PTA status
2. Format the payload matching store conventions:
   - `basePricePKR`: lowest available variant selling price
   - `originalPricePKR`: compare-at / MRP price (if higher than selling price)
   - `costPricePKR`: wholesale cost (~86% of `basePricePKR` if not specified by user)
   - `inStock`: `true`, `stockQty`: total units across colors/variants (e.g. `10` per variant if not specified)
   - `ptaApproved`: `true`, `isNew`: `true`, `warranty`: `"1 Year Official Warranty"`
3. Send `POST https://hamzaphone.store/api/admin/products` with JSON body `{ "product": { ... } }`.
4. Confirm to the user with the live product URL: `https://hamzaphone.store/product/<slug>`.

### 3. Edit a Product (Price, Name, Specs, Variants)
1. Fetch the existing product via `GET /api/admin/products` so you have its exact `id`, `slug`, `variants`, and `colors`.
2. Merge the user's requested changes (e.g. updated `basePricePKR` or variant prices).
3. Send `PUT https://hamzaphone.store/api/admin/products` with `{ "product": { "id": "<id>", "slug": "<slug>", ...updatedFields } }`.

### 4. Restock or Mark Out of Stock
- **Quick Restock:** Send `PATCH https://hamzaphone.store/api/admin/products` with:
  ```json
  { "id": "<id>", "action": "restock", "restockQty": 10 }
  ```
- **Mark Out of Stock (or Set Exact Stock):** Fetch the product and send `PUT https://hamzaphone.store/api/admin/products` with `inStock: false` and `stockQty: 0` (and update `variants` / `colors` `inStock: false, stockQty: 0` as needed).

### 5. Delete a Product
1. Confirm the exact product `id` and `slug` from `GET /api/admin/products` (ask the user for confirmation if the match is ambiguous).
2. Send `DELETE`:
   ```
   DELETE https://hamzaphone.store/api/admin/products?id=<id>&slug=<slug>
   ```

## Rules
- Never expose or print the `HAMZA_STORE_API_TOKEN` in responses.
- Always verify the final state (e.g., check `GET /api/admin/products` or the live product URL) after making a change and report a concise summary to the user.
