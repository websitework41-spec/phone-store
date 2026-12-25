# Client Antigravity Setup Guide (Hamza Phone Store)

This folder contains the **Store Manager Skill** for your client's Antigravity installation. It lets them add, edit, restock, mark out of stock, and delete products via natural-language commands **without** needing access to your source code, GitHub repo, or Store Settings.

## 1. Configure Server Environment Variables (On Your Hosting / Vercel)
Set these environment variables in your deployment (see `.env.example` in the repo root):

- `ADMIN_OWNER_PASSCODE` — Your private passcode (unlocks all tabs including **Settings**)
- `ADMIN_MANAGER_PASSCODE` — Client's passcode for `/admin` (unlocks Products, Inventory, Orders, Coupons, Customers, Analytics — **hides Settings**)
- `ADMIN_API_TOKEN` — A random secret token used by the client's Antigravity Skill
- `ADMIN_SESSION_SECRET` — A random secret for signing `/admin` session cookies

## 2. Install the Skill on the Client's Machine
1. Copy the `hamza-store-manager` folder into the client's global Antigravity skills directory:
   - **Windows:** `C:\Users\<ClientUsername>\.gemini\antigravity\skills\hamza-store-manager`
   - **macOS / Linux:** `~/.gemini/antigravity/skills/hamza-store-manager`
2. Set the `HAMZA_STORE_API_TOKEN` environment variable on the client's machine to match `ADMIN_API_TOKEN` from Step 1 (e.g. on Windows: `setx HAMZA_STORE_API_TOKEN "your-token"`).
3. Restart Antigravity on the client's machine.

## 3. Example Commands for Your Client
- *"Add this product: https://priceoye.pk/mobiles/oppo/oppo-a7-pro-5g"*
- *"Change the price of Oppo A7 Pro 5G 128GB to Rs. 135,000"*
- *"Mark Oppo A7 Pro 5G out of stock"*
- *"Restock Samsung Galaxy A55 by 15 units"*
- *"Delete [Product Name]"*
