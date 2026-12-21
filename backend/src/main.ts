import { ValidationPipe } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import appConfig from './config/app.config.js';
import cookieParser from 'cookie-parser';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const cfg = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);

  // Read the httpOnly refresh_token cookie into req.cookies.
  app.use(cookieParser());
  // credentials: true lets the browser send and store cookies cross-origin.
  // The origin must be exact (never '*') when credentials are allowed.
  app.enableCors({ origin: cfg.corsOrigin, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());

  if (cfg.env !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Ticket Booking API')
      .setDescription('Concert ticket booking: tiers, users and bookings')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'docs',
      app,
      SwaggerModule.createDocument(app, swaggerConfig),
    );
  }

  await app.listen(cfg.port);
}
await bootstrap();
