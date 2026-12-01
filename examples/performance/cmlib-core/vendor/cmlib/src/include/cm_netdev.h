/**
 * \file cm_netdev.h
 *
 * \brief Network device interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_NETDEV_H_
#define __CM_NETDEV_H_

#include "cm_obj.h"

/** \brief Net protocol */
typedef enum cm_net_protl {
    CM_NET_PROTL_TCP = 0,
    CM_NET_PROTL_UDP,
    CM_NET_PROTL_COAP,
} cm_net_protl_t;

/** \brief Network device driver */
typedef struct cm_netdev_driver {
    /**
     * \brief Create socket
     * \param[in] p_arg    : Driver argument
     * \param[in] protocol : net protocol
     * \return Socket Pointer for net, if NULL, create failed.
     */
    void* (*pfn_create)(void* p_arg, cm_net_protl_t protocol);

    /**
     * \brief Create socket and bind socket local port
     * \param[in] p_arg    : Driver argument
     * \param[in] protocol : Net protocol
     * \param[in] port     : Port need to bind
     * \retval  Socket Pointer for net, if NULL, create failed.
     */
    void* (*pfn_create_and_bind)(void*          p_arg,
                                 cm_net_protl_t protl,
                                 uint16_t       port);

    /**
     * \brief Delete socket
     * \param[in] p_arg  : Driver argument
     * \param[in] socket : Socket create from cm_netdev_create
     * \retval  0 Delete OK
     */
    int (*pfn_delete)(void* p_arg, void* socket);

    /**
     * \brief Connect server
     * \param[in] p_arg  : Driver argument
     * \param[in] socket : socket
     * \param[in] host   : The host string
     * \param[in] port   : Host port
     * \param[in] tmout  : The time out for unit millisecond
     * \retval   0 Connect OK
     * \retval < 0 Connect Failed
     */
    int (*pfn_connect)(void*       p_arg,
                       void*       socket,
                       const char* host,
                       uint16_t    port,
                       uint32_t    tmout);

    /**
     * \brief Send data to peer
     * \param[in] p_arg  : Driver argument
     * \param[in] socket : socket
     * \param[in] p_data : Pointer to data buffer
     * \param[in] size   : Data size
     * \param[in] tmout  : The time out for unit millisecond
     * \retval >= 0 Send OK
     * \retval <  0 Send Failed
     */
    int (*pfn_send)(void*       p_arg,
                    void*       socket,
                    const void* p_data,
                    uint32_t    size,
                    uint32_t    tmout);

    /**
     * \brief Send data to peer
     * \param[in] p_arg  : Driver argument
     * \param[in] socket : socket
     * \param[in] p_data : Pointer to data buffer
     * \param[in] size   : Data size
     * \param[in] host   : The host string
     * \param[in] port   : Host port
     * \param[in] tmout  : The time out for unit millisecond
     * \retval >= 0 Send OK
     * \retval <  0 Send Failed
     */
    int (*pfn_sendto)(void*       p_arg,
                      void*       socket,
                      const void* p_data,
                      uint32_t    size,
                      const char* host,
                      uint16_t    port,
                      uint32_t    tmout);

    /**
     * \brief Receive data
     * \param[in] p_arg  : Driver argument
     * \param[in] socket : socket
     * \param[in] p_buf  : Buffer for data storage
     * \param[in] size   : Buffer size
     * \param[in] tmout  : The time out for unit millisecond
     * \retval >= 0 Receive data size
     * \retval <  0 Receive error
     */
    int (*pfn_recv)(void*    p_arg,
                    void*    socket,
                    void*    p_buf,
                    uint32_t size,
                    uint32_t tmout);

    /**
     * \brief Receive data and get the remote info
     * \param[in] p_arg       : Driver argument
     * \param[in] socket      : socket
     * \param[in] p_buf       : Buffer for data storage
     * \param[in] size        : Buffer size
     * \param[in] p_remote    : Remote address
     * \param[in] remote_size : Buffer to remote size
     * \param[in] p_port      : Remote port
     * \param[in] tmout       : The time out for unit millisecond
     * \retval >= 0 Receive data size
     * \retval <  0 Receive error
     */
    int (*pfn_recvfrom)(void*     p_arg,
                        void*     socket,
                        void*     p_buf,
                        uint32_t  size,
                        char*     p_remote,
                        uint8_t   remote_size,
                        uint16_t* p_port,
                        uint32_t  tmout);
} cm_netdev_driver_t;

/** \brief Network device define */
typedef struct cm_netdev {
    cm_obj_t                  obj;
    void*                     p_arg;
    const cm_netdev_driver_t* p_driver;
} cm_netdev_t;

/** \brief Default network device */
extern cm_netdev_t* gp_netdev_default;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register a network device
 * \param[in] p_dev    : Pointer to the network device memory
 * \param[in] name     : Device name
 * \param[in] p_driver : Network device driver
 * \param[in] p_arg    : Driver argument
 * \return 0 Register OK.
 */
int cm_netdev_register(cm_netdev_t*              p_dev,
                       const char*               name,
                       const cm_netdev_driver_t* p_driver,
                       void*                     p_arg);

/**
 * \brief Find a network device
 * \param[in] name : Device name
 * \return !NULL, Pointer to the network device memory
 */
cm_netdev_t* cm_netdev_find(const char* name);

/**
 * \brief Create socket
 * \param[in] p_dev    : Pointer to the network device memory
 * \param[in] protocol : net protocol
 * \return Socket Pointer for net, if NULL, create failed.
 */
void* cm_netdev_create(cm_netdev_t* p_dev, cm_net_protl_t protocol);

/**
 * \brief Create socket and bind socket local port
 * \param[in] p_dev    : Pointer to the network device memory
 * \param[in] protocol : Net protocol
 * \param[in] port     : Port need to bind
 * \retval  Socket Pointer for net, if NULL, create failed.
 */
void* cm_netdev_create_and_bind(cm_netdev_t*   p_dev,
                                cm_net_protl_t protl,
                                uint16_t       port);

/**
 * \brief Delete socket
 * \param[in] p_dev  : Pointer to the network device memory
 * \param[in] socket : Socket create from cm_netdev_create
 * \retval  0 Delete OK
 */
int cm_netdev_delete(cm_netdev_t* p_dev, void* socket);

/**
 * \brief Connect server
 * \param[in] p_dev  : Pointer to the network device memory
 * \param[in] socket : socket
 * \param[in] host   : The host string
 * \param[in] port   : Host port
 * \param[in] tmout  : The time out for unit millisecond
 * \retval   0 Connect OK
 * \retval < 0 Connect Failed
 */
int cm_netdev_connect(cm_netdev_t* p_dev,
                      void*        socket,
                      const char*  host,
                      uint16_t     port,
                      uint32_t     tmout);

/**
 * \brief Send data to peer
 * \param[in] p_dev  : Pointer to the network device memory
 * \param[in] socket : socket
 * \param[in] p_data : Pointer to data buffer
 * \param[in] size   : Data size
 * \param[in] tmout  : The time out for unit millisecond
 * \retval >= 0 Send OK
 * \retval <  0 Send Failed
 */
int cm_netdev_send(cm_netdev_t* p_dev,
                   void*        socket,
                   const void*  p_data,
                   uint32_t     size,
                   uint32_t     tmout);

/**
 * \brief Send data to peer
 * \param[in] p_dev  : Pointer to the network device memory
 * \param[in] socket : socket
 * \param[in] p_data : Pointer to data buffer
 * \param[in] size   : Data size
 * \param[in] host   : The host string
 * \param[in] port   : Host port
 * \param[in] tmout  : The time out for unit millisecond
 * \retval >= 0 Send OK
 * \retval <  0 Send Failed
 */
int cm_netdev_sendto(cm_netdev_t* p_dev,
                     void*        socket,
                     const void*  p_data,
                     uint32_t     size,
                     const char*  host,
                     uint16_t     port,
                     uint32_t     tmout);

/**
 * \brief Receive data
 * \param[in] p_dev  : Pointer to the network device memory
 * \param[in] socket : socket
 * \param[in] p_buf  : Buffer for data storage
 * \param[in] size   : Buffer size
 * \param[in] tmout  : The time out for unit millisecond
 * \retval >= 0 Receive data size
 * \retval <  0 Receive error
 */
int cm_netdev_recv(cm_netdev_t* p_dev,
                   void*        socket,
                   void*        p_buf,
                   uint32_t     size,
                   uint32_t     tmout);

/**
 * \brief Receive data and get the remote info
 * \param[in] p_dev       : Pointer to the network device memory
 * \param[in] socket      : socket
 * \param[in] p_buf       : Buffer for data storage
 * \param[in] size        : Buffer size
 * \param[in] p_remote    : Remote address
 * \param[in] remote_size : Buffer to remote size
 * \param[in] p_port      : Remote port
 * \param[in] tmout       : The time out for unit millisecond
 * \retval >= 0 Receive data size
 * \retval <  0 Receive error
 */
int cm_netdev_recvfrom(cm_netdev_t* p_dev,
                       void*        socket,
                       void*        p_buf,
                       uint32_t     size,
                       char*        p_remote,
                       uint8_t      remote_size,
                       uint16_t*    p_port,
                       uint32_t     tmout);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_NETDEV_H_
