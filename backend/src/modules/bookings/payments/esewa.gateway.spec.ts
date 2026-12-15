import { createHmac } from 'node:crypto';
import { EsewaGateway } from './esewa.gateway.js';

const SECRET = '8gBm/:&EnhH.1/q';

function gateway() {
  return new EsewaGateway({
    frontendUrl: 'http://app.test',
    publicApiUrl: 'http://api.test',
    nprPerUsd: 1,
    timeoutMs: 1000,
    esewa: {
      formUrl: 'https://esewa.test/form',
      statusUrl: 'https://esewa.test/status/',
      productCode: 'EPAYTEST',
      secretKey: SECRET,
    },
    khalti: { baseUrl: '', secretKey: '' },
  });
}

const sign = (msg: string) =>
  createHmac('sha256', SECRET).update(msg).digest('base64');

describe('EsewaGateway', () => {
  it('builds a form signed over total_amount, transaction_uuid, product_code', () => {
    const form = gateway().instructions(
      { txnId: 'bk1-abc', paymentUrl: null },
      1050,
    );
    expect(form.fields.total_amount).toBe('10.5'); // rupees, not paisa
    expect(form.fields.signature).toBe(
      sign('total_amount=10.5,transaction_uuid=bk1-abc,product_code=EPAYTEST'),
    );
    expect(form.fields.failure_url).toBe(
      'http://api.test/payments/esewa/failure/bk1-abc',
    );
  });

  function callbackData(overrides: Record<string, string> = {}) {
    const data: Record<string, string> = {
      transaction_code: '000AE01',
      status: 'COMPLETE',
      total_amount: '10.5',
      transaction_uuid: 'bk1-abc',
      product_code: 'EPAYTEST',
      signed_field_names:
        'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names',
    };
    data.signature = sign(
      data.signed_field_names
        .split(',')
        .map((f) => `${f}=${data[f]}`)
        .join(','),
    );
    return Buffer.from(JSON.stringify({ ...data, ...overrides })).toString(
      'base64',
    );
  }

  it('accepts a correctly signed callback', () => {
    expect(gateway().parseCallback(callbackData()).transaction_uuid).toBe(
      'bk1-abc',
    );
  });

  it('rejects a callback whose fields were changed', () => {
    expect(() =>
      gateway().parseCallback(callbackData({ transaction_uuid: 'bk2-other' })),
    ).toThrow(/signature/);
  });

  it('rejects data that is not base64 JSON', () => {
    expect(() => gateway().parseCallback('not-json')).toThrow();
  });
});
