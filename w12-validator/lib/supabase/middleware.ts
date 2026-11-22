import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Solo decide "¿hay sesión?" — nunca "¿ya tiene organización?". Esa
// segunda pregunta vive en app/validador/layout.tsx y en app/onboarding/page.tsx
// (server components, ya con acceso a `profiles`), no aquí, para no
// duplicar una consulta a la base de datos en cada request que pasa por
// el middleware.
// Ninguna página pública muestra datos de clientes: todo lo de /validador
// exige sesión. /pricing, /about y /simulador solo leen pricing_evidence (datos del
// venture). Son públicas (semana 14): un precio sin página pública es un
// secreto, no un precio (PACKET §9).
// /interes (semana 15) es pública: el destino de las piezas de distribución.
// Solo escribe (insert-only), nunca muestra datos.
const RUTAS_PUBLICAS = ["/", "/login", "/auth/callback", "/auth/signout", "/pricing", "/about", "/simulador", "/interes"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    // Sin credenciales configuradas dejamos pasar la request tal cual:
    // las páginas server-side lanzarán el error explícito de configuración.
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[]
      ) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const esRutaPublica = RUTAS_PUBLICAS.includes(pathname);

  if (!user && !esRutaPublica) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
