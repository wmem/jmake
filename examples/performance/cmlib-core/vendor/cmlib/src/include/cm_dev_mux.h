/**
 * \file cm_dev_mux.h
 *
 * \brief Dev mux interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_DEV_MUX_H_
#define __CM_DEV_MUX_H_

#include "cm_ringbuf.h"
#include "cm_dev.h"
#include "cm_os.h"

/** \brief Device mux info */
typedef struct cm_dev_sub_info {
    const char* name;
    uint8_t     mux;
    uint8_t*    buf;
    uint32_t    size;
} cm_dev_sub_info_t;

/** \brief Device mux sub device */
typedef struct cm_dev_mux_sub {
    struct cm_dev_mux* p_mux;
    cm_dev_t           dev;
    cm_ringbuf_t       ring;
    uint8_t            mux;
} cm_dev_mux_sub_t;

/** \brief Device mux */
typedef struct cm_dev_mux {
    cmos_mutex_t      p_mutex;
    cm_dev_t*         p_src;
    uint8_t           temp[260];
    uint32_t          recv;
    uint32_t          frame_size;
    uint8_t           count;
    cm_dev_mux_sub_t* p_sub;
} cm_dev_mux_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize a device mux
 * \param[in] p_mux   : Pointer to device mux
 * \param[in] src     : Source device name
 * \param[in] p_subs  : Pointer to sub device memory
 * \param[in] p_infos : Pointer to sub device info
 * \param[in] count   : Sub device count
* \return 0 Register OK
*/
int cm_dev_mux_init(cm_dev_mux_t*            p_mux,
                    const char*              src,
                    cm_dev_mux_sub_t*        p_subs,
                    const cm_dev_sub_info_t* p_infos,
                    uint8_t                  count);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_DEV_MUX_H_

//end file
