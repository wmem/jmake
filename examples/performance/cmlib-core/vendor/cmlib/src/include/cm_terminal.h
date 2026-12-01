/**
 * \file cm_terminal.h
 *
 * \brief Terminal interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_TERMINAL_H_
#define __CM_TERMINAL_H_

#include "stdint.h"
#include "stdarg.h"
#include "cm_msg_queue.h"

/**
 * \brief Callback to handle line data
 * \param[in] p_arg: Callback argument
 * \param[in] line : Pointer to the data line
 * \param[in] size : Data size
 * \return None
 */
typedef void (*cm_terminal_line_t)(void* p_arg, char* line, uint16_t size);

/**
 * \brief Callback to handle complete
 * \param[in] p_arg  : Callback argument
 * \param[in] prefix : Prefix received
 * \param[in] max    : Buffer max
 * \return None
 */
typedef void (*cm_terminal_complete_t)(void* p_arg, char* prefix, uint16_t max);

/** \brief Terminal info */
typedef struct cm_terminal_info {
    void*       p_history;
    void*       p_recv_buf;
    void*       p_send_buf;
    uint16_t    recv_size;
    uint16_t    send_size;
    uint16_t    his_size;
    const char* device;
    const char* prompt;

    cm_terminal_line_t     pfn_line_handle;
    cm_terminal_complete_t pfn_complete;
} cm_terminal_info_t;

/** \brief Terminal state */
typedef enum cm_terminal_stat {
    CM_TERMINAL_STATE_WAIT_NORMAL,
    CM_TERMINAL_STATE_WAIT_SPEC_KEY,
    CM_TERMINAL_STATE_WAIT_FUNC_KEY,
} cm_terminal_stat_t;

/** \brief Terminal define */
typedef struct cm_terminal {
    void*                     p_sem;
    void*                     p_dev;
    void*                     p_arg;
    uint16_t                  line_size;
    char*                     line;
    uint16_t                  line_position;
    uint16_t                  line_cur_pos;
    uint8_t                   echo_mode;
    const char*               prompt;
    cm_terminal_stat_t        stat;
    uint16_t                  history_used;
    uint16_t                  history_current;
    uint16_t                  history_count;
    cm_msg_queue_t            msg_queue;
    const cm_terminal_info_t* p_info;
} cm_terminal_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize the terminal.
 * \note Input reserves one byte for NUL. Excess characters are ignored until
 *       editing or newline; a completed line can contain at most recv_size-1
 *       bytes. Provide non-NULL buffers for nonzero sizes. Completion callbacks
 *       must keep the result NUL-terminated within their supplied capacity.
 * \param[in] p_terminal : Pointer to the terminal memory
 * \param[in] p_info     : Pointer to the terminal config info
 * \param[in] p_arg      : Callback argument
 * \param[in] echo_mode  : Is echo input
 * \return None
 */
void cm_terminal_init(cm_terminal_t*            p_terminal,
                      const cm_terminal_info_t* p_info,
                      void*                     p_arg,
                      uint8_t                   echo_mode);

/**
 * \brief configure the terminal device
 * \param[in] p_ter : Pointer to the terminal memory
 * \return 0, config OK
 */
int cm_terminal_dev_cfg(cm_terminal_t* p_ter, const char* name);

/**
 * \brief Get a char from terminal
 * \return >= 0 Char be get
 */
int cm_terminal_getchar(void* p_ter);

/**
 * \brief Read data from terminal
 * \param[in] p_terminal : Pointer to the terminal memory
 * \param[in] p_data     : Pointer to the data buffer
 * \param[in] size       : Buffer size
 * \return > 0 Size to be read
 */
int cm_terminal_read(void* p_terminal, void* p_buf, uint16_t size);

/**
 * \brief Write data to terminal
 * \param[in] p_terminal : Pointer to the terminal memory
 * \param[in] p_data     : Pointer to the data buffer
 * \param[in] size       : Buffer size
 * \return > 0 Size to be write
 */
int cm_terminal_write(void* p_terminal, const void* p_buf, uint16_t size);

/**
 * \brief Terminal thread entry
 * \param[in] p_ter : Pointer to the terminal memory
 * \return None
 */
void cm_terminal_thread(void* p_ter);

/**
 * \brief Format output, emitting at most send_size-1 stored bytes (not NUL).
 * \note Newline translation may add CR bytes to the actual device output.
 *       A zero send_size emits nothing.
 * \param[in] p_terminal: Pointer to the terminal memory
 * \param[in] format    : Print info format
* \return None
*/
void cm_terminal_print(void* p_terminal, const char* format, ...);

/**
 * \brief Format output, emitting at most send_size-1 stored bytes (not NUL).
 * \note Newline translation may add CR bytes to the actual device output.
 *       A zero send_size emits nothing.
 * \param[in] p_terminal: Pointer to the terminal memory
 * \param[in] format    : Print info format
* \return None
*/
void cm_terminal_print_ap(void* p_terminal, const char* format, va_list ap);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_TERMINAL_H_
