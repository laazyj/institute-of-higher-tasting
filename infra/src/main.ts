import { App } from "aws-cdk-lib";

import { buildApp } from "./app.js";

buildApp(new App(), process.env, process.cwd()).synth();
