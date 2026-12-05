import { z } from "zod";

// Without this, Zod probes `new Function`, and the Content-Security-Policy reports a violation.
// main.tsx imports this module first, so the setting applies before a module parses a value.
z.config({ jitless: true });
