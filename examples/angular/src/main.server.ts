import { mergeApplicationConfig } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import type { BootstrapContext } from '@angular/platform-browser';
import { RenderMode, provideServerRendering, withRoutes } from '@angular/ssr';
import { App } from './app';
import { config } from './app.config';

const serverConfig = mergeApplicationConfig(config, {
  providers: [
    provideServerRendering(
      withRoutes([{ path: '**', renderMode: RenderMode.Server }]),
    ),
  ],
});

export default (context: BootstrapContext) =>
  bootstrapApplication(App, serverConfig, context);
