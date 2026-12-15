import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { addGraphqlSwaggerDocumentation } from './graphql.swagger';
import type { IncomingMessage, ServerResponse } from 'http';

let appPromise: Promise<INestApplication> | undefined;

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const config = new DocumentBuilder()
    .setTitle('OneSearch API')
    .setDescription(
      'OpenAPI documentation for the OneSearch REST and GraphQL APIs.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('GraphQL', 'Execute all GraphQL queries and mutations')
    .build();
  const document = addGraphqlSwaggerDocumentation(
    SwaggerModule.createDocument(app, config),
  );
  SwaggerModule.setup('api', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  app.useGlobalPipes(new ValidationPipe());
  app.enableCors();

  await app.init();
  return app;
}

function getApp() {
  appPromise ??= bootstrap();
  return appPromise;
}

export async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const app = await getApp();
  app.getHttpAdapter().getInstance()(request, response);
}

export default handler;

if (!process.env.VERCEL) {
  getApp().then(app => app.listen(Number(process.env.PORT) || 5000));
}
