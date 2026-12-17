# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: fase-a-final.spec.ts >> Fase A - Pase final >> 2. Crear rutina individual A/B/C y persiste tras recarga
- Location: e2e\fase-a-final.spec.ts:81:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.waitFor: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /nueva rutina/i }) to be visible

```

# Page snapshot

```yaml
- generic [ref=f2e3]:
  - main [ref=f2e6]:
    - generic [ref=f2e8]:
      - img "Cronos Gym" [ref=f2e9]
      - heading "CRONOS GYM" [level=2] [ref=f2e10]
      - paragraph [ref=f2e11]: Tu templo. Tus marcas. Tu progreso.
      - button "Continuar con Google" [ref=f2e12] [cursor=pointer]
      - button "Iniciar con correo electrónico" [ref=f2e13] [cursor=pointer]
      - link "Explorar como invitado" [ref=f2e14] [cursor=pointer]:
        - /url: "#"
      - generic [ref=f2e15]:
        - generic [ref=f2e16]: ⚡ Mapeo de máquinas
        - generic [ref=f2e17]: 📊 Registro de series y RPE
        - generic [ref=f2e18]: 🤖 Coach con IA integrada
  - navigation "Navegación lateral" [ref=f2e19]:
    - generic [ref=f2e21]:
      - img "Cronos" [ref=f2e22]
      - generic [ref=f2e23]: CRONOS
    - list [ref=f2e24]:
      - listitem [ref=f2e25]:
        - link "Ir al inicio" [ref=f2e26] [cursor=pointer]:
          - /url: /inicio
          - generic [ref=f2e31]: Inicio
      - listitem [ref=f2e32]:
        - link "Ir a tus rutinas" [ref=f2e33] [cursor=pointer]:
          - /url: /rutinas
          - generic [ref=f2e39]: Rutinas
      - listitem [ref=f2e40]:
        - link "Ir a entrenar" [ref=f2e41] [cursor=pointer]:
          - /url: /entrenar
      - listitem [ref=f2e45]:
        - link "Ir a tu perfil" [ref=f2e46] [cursor=pointer]:
          - /url: /perfil
          - generic [ref=f2e51]: Perfil
    - separator [aria-hidden] [ref=f2e52]
    - list [ref=f2e53]:
      - listitem [ref=f2e54]:
        - link "Ir a tus rangos" [ref=f2e55] [cursor=pointer]:
          - /url: /rangos
          - generic [ref=f2e60]: Rangos
      - listitem [ref=f2e61]:
        - link "Ir a tu progreso" [ref=f2e62] [cursor=pointer]:
          - /url: /progreso
          - generic [ref=f2e70]: Progreso
    - button "Contraer la barra lateral" [expanded] [ref=f2e72] [cursor=pointer]
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | 
  3   | const EMAIL = process.env.E2E_TEST_EMAIL!;
  4   | const PASSWORD = process.env.E2E_TEST_PASSWORD!;
  5   | 
  6   | const UNIQUE_SUFFIX = `E2E-${Date.now()}`;
  7   | 
  8   | async function ensureLoggedIn(page) {
  9   |   // Si ya estamos en /rutinas con sesión, no hacemos nada.
  10  |   if (page.url().includes("/rutinas")) {
  11  |     const newBtn = page.getByRole("button", { name: /nueva rutina/i });
  12  |     if (await newBtn.isVisible()) return;
  13  |   }
  14  | 
  15  |   await page.goto("/inicio");
  16  |   await page.waitForLoadState("networkidle");
  17  | 
  18  |   // Si ya hay sesión activa (no hay dialog de auth), ir a /rutinas directamente.
  19  |   const dialog = page.getByRole("dialog", { name: /bienvenido a cronos/i });
  20  |   if (!(await dialog.isVisible())) {
  21  |     await page.goto("/rutinas");
  22  |     await page.waitForLoadState("networkidle");
  23  |     await page.getByText(/cargando…/i).waitFor({ state: "hidden", timeout: 15_000 });
  24  |     return;
  25  |   }
  26  | 
  27  |   // Hay que hacer login
  28  |   const emailBtn = page.getByRole("button", { name: /iniciar con correo electrónico/i });
  29  |   if (await emailBtn.isVisible()) await emailBtn.click();
  30  | 
  31  |   await page.getByPlaceholder(/tu@correo\.com/).fill(EMAIL);
  32  |   await page.getByPlaceholder(/\.{6,}/).fill(PASSWORD);
  33  |   await page.getByRole("button", { name: /iniciar sesión/i }).click();
  34  | 
  35  |   await page.waitForURL("**/inicio", { timeout: 15_000 });
  36  |   // Esperar a que AuthGate termine de cargar (desaparece "Cargando…").
  37  |   await page.getByText(/cargando…/i).waitFor({ state: "hidden", timeout: 15_000 });
  38  |   await page.waitForTimeout(1000);
  39  |   // Tras el login, ir a /rutinas directamente.
  40  |   await page.goto("/rutinas");
  41  |   await page.waitForLoadState("networkidle");
  42  |   await page.waitForTimeout(1000);
  43  |   // Esperar a que el botón "Nueva rutina" sea visible (la sesión debe estar lista).
  44  |   await page.getByRole("button", { name: /nueva rutina/i }).waitFor({ state: "visible", timeout: 30_000 });
  45  | }
  46  | 
  47  | async function goToRutinas(page) {
  48  |   await page.goto("/rutinas");
  49  |   await page.waitForLoadState("networkidle");
  50  |   await page.waitForTimeout(1000);
  51  |   // Esperar a que AuthGate termine de cargar.
  52  |   await page.getByText(/cargando…/i).waitFor({ state: "hidden", timeout: 15_000 });
  53  |   // Esperar a que el botón "Nueva rutina" sea visible (la sesión debe estar lista).
> 54  |   await page.getByRole("button", { name: /nueva rutina/i }).waitFor({ state: "visible", timeout: 30_000 });
      |                                                             ^ Error: locator.waitFor: Test timeout of 30000ms exceeded.
  55  | }
  56  | 
  57  | test.describe("Fase A - Pase final", () => {
  58  |   test.beforeEach(async ({ page }) => {
  59  |     await ensureLoggedIn(page);
  60  |   });
  61  | 
  62  |   // ── Punto 1 ── /rutinas carga sin error de hooks
  63  |   test("1. /rutinas carga sin error Rendered fewer hooks", async ({ page }) => {
  64  |     await goToRutinas(page);
  65  | 
  66  |     for (let i = 0; i < 3; i += 1) {
  67  |       await page.reload();
  68  |       await page.waitForLoadState("networkidle");
  69  |       await page.waitForTimeout(500);
  70  |     }
  71  | 
  72  |     const hooksError = page.getByText(/Rendered fewer hooks than expected/);
  73  |     await expect(hooksError).not.toBeVisible();
  74  | 
  75  |     await expect(
  76  |       page.locator("text=/rutinas|cargando|no tienes rutinas/i").first()
  77  |     ).toBeVisible();
  78  |   });
  79  | 
  80  |   // ── Punto 2 ── Crear rutina individual con días A/B/C
  81  |   test("2. Crear rutina individual A/B/C y persiste tras recarga", async ({ page }) => {
  82  |     const title = `E2E Individual ${UNIQUE_SUFFIX}`;
  83  | 
  84  |     await goToRutinas(page);
  85  |     await expect(page.getByRole("button", { name: /nueva rutina/i })).toBeVisible();
  86  |     await page.getByRole("button", { name: /nueva rutina/i }).click();
  87  | 
  88  |     await page.getByPlaceholder(/nombre de la rutina/i).first().fill(title);
  89  | 
  90  |     // Una rutina individual nueva empieza con 0 días: hay que añadir días primero
  91  |     await page.getByRole("button", { name: /añadir día de entrenamiento/i }).click();
  92  |     await page.waitForTimeout(300);
  93  |     await page.getByRole("button", { name: /añadir día de entrenamiento/i }).click();
  94  |     await page.waitForTimeout(300);
  95  | 
  96  |     // Día A (índice 0)
  97  |     await page.getByRole("button", { name: /añadir ejercicio al día/i }).first().click();
  98  |     await page.getByRole("textbox", { name: /buscar/i }).first().fill("Sentadilla");
  99  |     await page.getByRole("button", { name: /sentadilla/i }).first().click();
  100 |     await page.waitForTimeout(800);
  101 | 
  102 |     // Día B (índice 1)
  103 |     const addBtns = page.getByRole("button", { name: /añadir ejercicio al día/i });
  104 |     await addBtns.nth(1).click();
  105 |     await page.getByRole("textbox", { name: /buscar/i }).first().fill("Press de banca");
  106 |     await page.getByRole("button", { name: /press de banca/i }).first().click();
  107 |     await page.waitForTimeout(800);
  108 | 
  109 |     // Día C (índice 2)
  110 |     await addBtns.nth(2).click();
  111 |     await page.getByRole("textbox", { name: /buscar/i }).first().fill("Remo con barra");
  112 |     await page.getByRole("button", { name: /remo con barra/i }).first().click();
  113 |     await page.waitForTimeout(800);
  114 | 
  115 |     await page.getByRole("button", { name: /guardar rutina/i }).click();
  116 |     // El mensaje real de la app es "Rutina guardada." ("guardada", no "guardado")
  117 |     await page.getByText(/guardad[oa]/i).first().waitFor({ state: "visible", timeout: 15_000 });
  118 |     await page.getByRole("button", { name: /cerrar editor/i }).click();
  119 | 
  120 |     await page.reload();
  121 |     await page.waitForLoadState("networkidle");
  122 | 
  123 |     await expect(page.getByText(title)).toBeVisible();
  124 |     // La lista solo muestra contadores, no nombres de ejercicios
  125 |     await expect(page.getByText(/3 días/i)).toBeVisible();
  126 |     await expect(page.getByText(/3 ejercicios/i)).toBeVisible();
  127 |   });
  128 | 
  129 |   // ── Punto 3 ── Crear rutina semanal, mover sesión en planificador
  130 |   test("3. Crear rutina semanal y mover sesión en planificador", async ({ page }) => {
  131 |     const title = `E2E Semanal ${UNIQUE_SUFFIX}`;
  132 | 
  133 |     await goToRutinas(page);
  134 |     await expect(page.getByRole("button", { name: /nueva rutina/i })).toBeVisible();
  135 |     await page.getByRole("button", { name: /nueva rutina/i }).click();
  136 |     await page.getByPlaceholder(/nombre de la rutina/i).first().fill(title);
  137 |     await page.getByRole("button", { name: /semanal/i }).click();
  138 | 
  139 |     // Añadir ejercicios a lunes y martes
  140 |     await page.getByRole("button", { name: /añadir ejercicio al día/i }).first().click();
  141 |     await page.getByRole("textbox", { name: /buscar/i }).first().fill("Sentadilla");
  142 |     await page.getByRole("button", { name: /sentadilla/i }).first().click();
  143 |     await page.waitForTimeout(800);
  144 | 
  145 |     const addBtns = page.getByRole("button", { name: /añadir ejercicio al día/i });
  146 |     await addBtns.nth(1).click();
  147 |     await page.getByRole("textbox", { name: /buscar/i }).first().fill("Press de banca");
  148 |     await page.getByRole("button", { name: /press de banca/i }).first().click();
  149 |     await page.waitForTimeout(800);
  150 | 
  151 |     await page.getByRole("button", { name: /guardar rutina/i }).click();
  152 |     await page.getByText(/guardad[oa]/i).first().waitFor({ state: "visible", timeout: 15_000 });
  153 |     await page.getByRole("button", { name: /cerrar editor/i }).click();
  154 | 
```