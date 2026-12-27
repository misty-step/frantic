import { readFileSync } from "node:fs";
import { bloodPath, installBlood } from "../public/blood.js";

installBlood(new WebAssembly.Module(readFileSync(new URL("../public" + bloodPath, import.meta.url))));
