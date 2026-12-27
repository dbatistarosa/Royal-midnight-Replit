import { es } from "date-fns/locale/es";
import type { LanguagePack } from "../i18n";
import messages from "./es.json";
import serverPatterns from "./es.server.json";

const spanish: LanguagePack = { messages, serverPatterns, dateLocale: es };
export default spanish;
