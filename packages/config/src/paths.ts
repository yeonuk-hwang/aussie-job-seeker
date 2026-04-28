import envPaths from "env-paths";
import pkg from "../package.json";

const APP_NAME = pkg.name.split("/")[0].replace("@", "");
export const APP_PATHS = envPaths(APP_NAME, { suffix: "" });
