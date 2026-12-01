/**
 * \file cm_str.c
 *
 * \brief String interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "ctype.h"
#include "string.h"
#include "cm_def.h"
#include "cm_str.h"

static int8_t __str2data(char hex)
{
    if (hex >= '0' && hex <= '9') {
        return (hex - '0');
    } else if (hex >= 'a' && hex <= 'f') {
        return (hex - 'a' + 10);
    } else if (hex >= 'A' && hex <= 'F') {
        return (hex - 'A' + 10);
    } else {
        return -1;
    }
}

int cm_str_hex2byte(const char* hex, uint8_t* p_buf, uint32_t size)
{
    uint32_t i = 0;
    int8_t   high, low;

    if (!hex || !p_buf || !size) {
        return -1;
    }

    if (strlen(hex) % 2 != 0) {
        return -1;
    }

    for (i = 0; (i < size && hex[i * 2] != 0); i++) {
        high = __str2data(hex[i * 2]);
        low  = __str2data(hex[i * 2 + 1]);

        if (high < 0 || low < 0) {
            return -1; // 无效的十六进制字符
        }

        p_buf[i] = (high << 4) | low;
    }

    return i;
}

void cm_str_byte2hex(const uint8_t* p_data, uint32_t size, char* p_buf)
{
    const char* zEncode = "0123456789ABCDEF";
    uint32_t    i = 0, j = 0;
    for (i = 0; i < size; i++) {
        p_buf[j++] = zEncode[(p_data[i] >> 4) & 0xf];
        p_buf[j++] = zEncode[(p_data[i]) & 0xf];
    }
}

uint8_t cm_str_hex_string_check(const char* data)
{
    uint32_t len;

    if (!data) {
        return 0;
    }

    len = strlen(data);
    for (uint32_t i = 0; i < len; i++) {
        if (!((data[i] >= '0' && data[i] <= '9') ||
              (data[i] >= 'a' && data[i] <= 'f') ||
              (data[i] >= 'A' && data[i] <= 'F'))) {
            return 0;
        }
    }

    return 1;
}

char* cm_str_trimmed(char* p_buf)
{
    char*    p_ret = CM_NULL;
    uint16_t str_len;

    if (!p_buf) {
        return CM_NULL;
    }

    str_len = strlen(p_buf);

    // Find first non-space char
    p_ret = p_buf;
    while (*p_ret && isspace((uint8_t)*p_ret)) {
        p_ret++;
    }

    // If all are space, return empty string
    if (*p_ret == '\0') {
        *p_buf = '\0';
        return p_buf;
    }

    // If there are space at the beginning, move the string
    if (p_ret != p_buf) {
        memmove(p_buf, p_ret, strlen(p_ret) + 1);
    }

    // Replace the trailing space with '\0'
    str_len = strlen(p_buf);
    for (int i = str_len - 1; i >= 0; i--) {
        if (isspace((uint8_t)p_buf[i])) {
            p_buf[i] = '\0';
        } else {
            break;
        }
    }

    return p_buf;
}

int cm_str_argument(char* str, int argc, char** argv)
{
    char* start     = CM_NULL;
    int   count     = 0;
    int   count_ret = 0;
    int   in_quote  = 0;

    if (!str || argc < 0 || (argc > 0 && !argv)) {
        return 0;
    }

    while (*str != '\0') {
        if (!in_quote) {
            if (isspace((uint8_t)(*str))) {
                if (start) {
                    *str          = '\0';
                    if (count < argc) argv[count++] = start;
                    count_ret++;
                    start = CM_NULL;
                }
            } else if (*str == '"') {
                in_quote = 1;
                start    = str + 1;
            } else {
                if (!start) {
                    start = str;
                }
            }
        } else if (*str == '"') {
            *str          = '\0';
            if (count < argc) argv[count++] = start;
            count_ret++;
            start    = CM_NULL;
            in_quote = 0;
        }
        str++;
    }

    if (start) {
        if (count < argc) argv[count++] = start;
        count_ret++;
    }

    return count_ret;
}

void cm_str_print_memory(const void* p_data,
                         uint32_t    size,
                         int         (*pfn_print)(const char* format, ...))
{
    extern int(isprint)(int c);
    size_t   address = (size_t)p_data;
    size_t   ptr     = address / 16 * 16;
    uint8_t* buf     = (void*)0;
    int      i       = 0;

    pfn_print("\n");
    pfn_print("address \t");
    for (i = 0; i < 10; i++) {
        pfn_print("%d   ", i);
    }
    for (i = 10; i < 16; i++) {
        pfn_print("%c   ", i - 10 + 'A');
    }

    pfn_print("\n");
    pfn_print("--------------------------------------------------");
    pfn_print("--------------------------------------------------\n");

    do {
        pfn_print("0x%x\t", ptr);
        if (ptr < 0x100000) {
            pfn_print("\t");
        }

        buf = (uint8_t*)ptr;
        for (i = 0; i < 16; i++) {
            if (ptr + i < address || ptr + i >= address + size) {
                pfn_print("    ");
                continue;
            }

            if (buf[i] < 0x10) {
                pfn_print("0%X  ", buf[i]);
            } else {
                pfn_print("%X  ", buf[i]);
            }
        }

        pfn_print(" | ");
        for (i = 0; i < 16; i++) {
            if (ptr + i < address || ptr + i >= address + size) {
                pfn_print(" ");
                continue;
            }

            if (!isprint(buf[i]) || buf[i] >= 0x80) {
                pfn_print("%c", '.');
            } else {
                pfn_print("%c", (char)buf[i]);
            }
        }

        pfn_print("\n");
        ptr += 16;
    } while (ptr < address + size);

    pfn_print("--------------------------------------------------");
    pfn_print("--------------------------------------------------\n");
}

//end file
