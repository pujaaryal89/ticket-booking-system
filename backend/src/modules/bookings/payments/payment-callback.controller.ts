import {
  Controller,
  Get,
  Inject,
  Logger,
  Param,
  Query,
  Redirect,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator.js';
import paymentConfig from '../../../config/payment.config.js';
import { BookingsService } from '../bookings.service.js';
import { EsewaGateway } from './esewa.gateway.js';

/**
 * Where eSewa and Khalti send the user's BROWSER after a payment.
 * Public (no JWT): the gateway redirect carries no token. Nothing in the
 * query is trusted; each handler only finds the booking and then asks the
 * gateway server-to-server. Finally the browser goes back to the React app.
 */
@ApiExcludeController()
@Public()
@Controller('payments')
export class PaymentCallbackController {
  private readonly logger = new Logger(PaymentCallbackController.name);

  constructor(
    private readonly bookings: BookingsService,
    private readonly esewa: EsewaGateway,
    @Inject(paymentConfig.KEY)
    private readonly cfg: ConfigType<typeof paymentConfig>,
  ) {}

  @Get('esewa/success')
  @Redirect()
  esewaSuccess(@Query('data') data = '') {
    return this.settle(
      'eSewa success',
      () => this.esewa.parseCallback(data).transaction_uuid,
    );
  }

  @Get('esewa/failure/:txnId')
  @Redirect()
  esewaFailure(@Param('txnId') txnId: string) {
    return this.settle('eSewa failure', () => txnId);
  }

  @Get('khalti/return')
  @Redirect()
  khaltiReturn(@Query('pidx') pidx = '') {
    return this.settle('Khalti return', () => pidx);
  }

  private async settle(
    source: string,
    getTxnId: () => string,
  ): Promise<{ url: string }> {
    const app = this.cfg.frontendUrl;
    try {
      const txnId = getTxnId();
      const booking = await this.bookings.settleByGatewayTxn(txnId);
      return { url: `${app}/#/payment/${booking.id}` };
    } catch (err) {
      this.logger.warn(
        `${source} callback rejected: ${(err as Error).message}`,
      );
      return { url: `${app}/#/payment/error` };
    }
  }
}
