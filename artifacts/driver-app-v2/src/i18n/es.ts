import { es } from "date-fns/locale/es";
import messages from "./es.json";
import serverPatterns from "./es.server.json";

const spanish = { messages: messages as Record<string, string>, serverPatterns: serverPatterns as Record<string, string>, dateLocale: es };
export default spanish;
