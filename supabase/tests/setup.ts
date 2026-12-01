import { beforeAll } from "vitest";
import { database } from "./harness";

// O PGlite pode levar minutos para subir a frio nesta máquina: a subida fica no hook (hookTimeout),
// e não no primeiro teste do arquivo, que estouraria o testTimeout de 60 s.
beforeAll(async () => {
  await database();
});
