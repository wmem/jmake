/**
 * \file cm_base64.c
 *
 * \brief Base64 implement
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "string.h"
#include "cm_base64.h"

static const char* base64char =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

int cm_base64_encode_len(int len)
{
    //3byte data to 4byte string
    //not 3byte enough will be add = for more
    uint32_t string_len  = len / 3 * 4;
    string_len          += len % 3 ? 4 : 0;
    string_len          += 1;
    return string_len;
}

int cm_base64_decode_len(int len)
{
    if (len % 4 != 0) {
        return -1;
    }
    return len / 4 * 3;
}

char* cm_base64_encode(const uint8_t* input, int len, char* base64)
{
    int           i, j;
    unsigned char current;

    for (i = 0, j = 0; i < len; i += 3) {
        current      = (input[i] >> 2);
        current     &= (unsigned char)0x3F;
        base64[j++]  = base64char[(int)current];

        current = ((unsigned char)(input[i] << 4)) & ((unsigned char)0x30);
        if (i + 1 >= len) {
            base64[j++] = base64char[(int)current];
            base64[j++] = '=';
            base64[j++] = '=';
            break;
        }
        current |= ((unsigned char)(input[i + 1] >> 4)) & ((unsigned char)0x0F);
        base64[j++] = base64char[(int)current];

        current = ((unsigned char)(input[i + 1] << 2)) & ((unsigned char)0x3C);
        if (i + 2 >= len) {
            base64[j++] = base64char[(int)current];
            base64[j++] = '=';
            break;
        }
        current |= ((unsigned char)(input[i + 2] >> 6)) & ((unsigned char)0x03);
        base64[j++] = base64char[(int)current];

        current     = ((unsigned char)input[i + 2]) & ((unsigned char)0x3F);
        base64[j++] = base64char[(int)current];
    }
    base64[j] = '\0';

    return base64;
}

int cm_base64_decode(const char* base64, uint8_t* output)
{
    int           i, j;
    unsigned char k;
    unsigned char temp[4];
    for (i = 0, j = 0; base64[i] != '\0'; i += 4) {
        memset(temp, 0xFF, sizeof(temp));
        for (k = 0; k < 64; k++) {
            if (base64char[k] == base64[i]) {
                temp[0] = k;
            }
        }
        for (k = 0; k < 64; k++) {
            if (base64char[k] == base64[i + 1]) {
                temp[1] = k;
            }
        }
        for (k = 0; k < 64; k++) {
            if (base64char[k] == base64[i + 2]) {
                temp[2] = k;
            }
        }
        for (k = 0; k < 64; k++) {
            if (base64char[k] == base64[i + 3]) {
                temp[3] = k;
            }
        }

        output[j++] =
            ((unsigned char)(((unsigned char)(temp[0] << 2)) & 0xFC)) |
            ((unsigned char)((unsigned char)(temp[1] >> 4) & 0x03));
        if (base64[i + 2] == '=') {
            break;
        }

        output[j++] =
            ((unsigned char)(((unsigned char)(temp[1] << 4)) & 0xF0)) |
            ((unsigned char)((unsigned char)(temp[2] >> 2) & 0x0F));
        if (base64[i + 3] == '=') {
            break;
        }

        output[j++] =
            ((unsigned char)(((unsigned char)(temp[2] << 6)) & 0xF0)) |
            ((unsigned char)(temp[3] & 0x3F));
    }

    return j;
}

//end file
