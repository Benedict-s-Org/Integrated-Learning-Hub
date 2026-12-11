/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars*/
import * as $protobuf from "protobufjs/minimal.js";

// Common aliases
const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;

// Exported root namespace
const $root = $protobuf.roots["default"] || ($protobuf.roots["default"] = {});

export const protocol = $root.protocol = (() => {

    /**
     * Namespace protocol.
     * @exports protocol
     * @namespace
     */
    const protocol = {};

    protocol.Geometry = (function() {

        /**
         * Properties of a Geometry.
         * @memberof protocol
         * @interface IGeometry
         * @property {number|null} [voxel] Geometry voxel
         * @property {string|null} [faceName] Geometry faceName
         * @property {Array.<number>|null} [at] Geometry at
         * @property {Uint8Array|null} [positions] Geometry positions
         * @property {Uint8Array|null} [uvs] Geometry uvs
         * @property {Uint8Array|null} [indices] Geometry indices
         * @property {Uint8Array|null} [lights] Geometry lights
         */

        /**
         * Constructs a new Geometry.
         * @memberof protocol
         * @classdesc Represents a Geometry.
         * @implements IGeometry
         * @constructor
         * @param {protocol.IGeometry=} [properties] Properties to set
         */
        function Geometry(properties) {
            this.at = [];
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Geometry voxel.
         * @member {number} voxel
         * @memberof protocol.Geometry
         * @instance
         */
        Geometry.prototype.voxel = 0;

        /**
         * Geometry faceName.
         * @member {string|null|undefined} faceName
         * @memberof protocol.Geometry
         * @instance
         */
        Geometry.prototype.faceName = null;

        /**
         * Geometry at.
         * @member {Array.<number>} at
         * @memberof protocol.Geometry
         * @instance
         */
        Geometry.prototype.at = $util.emptyArray;

        /**
         * Geometry positions.
         * @member {Uint8Array} positions
         * @memberof protocol.Geometry
         * @instance
         */
        Geometry.prototype.positions = $util.newBuffer([]);

        /**
         * Geometry uvs.
         * @member {Uint8Array} uvs
         * @memberof protocol.Geometry
         * @instance
         */
        Geometry.prototype.uvs = $util.newBuffer([]);

        /**
         * Geometry indices.
         * @member {Uint8Array} indices
         * @memberof protocol.Geometry
         * @instance
         */
        Geometry.prototype.indices = $util.newBuffer([]);

        /**
         * Geometry lights.
         * @member {Uint8Array} lights
         * @memberof protocol.Geometry
         * @instance
         */
        Geometry.prototype.lights = $util.newBuffer([]);

        // OneOf field names bound to virtual getters and setters
        let $oneOfFields;

        // Virtual OneOf for proto3 optional field
        Object.defineProperty(Geometry.prototype, "_faceName", {
            get: $util.oneOfGetter($oneOfFields = ["faceName"]),
            set: $util.oneOfSetter($oneOfFields)
        });

        /**
         * Creates a new Geometry instance using the specified properties.
         * @function create
         * @memberof protocol.Geometry
         * @static
         * @param {protocol.IGeometry=} [properties] Properties to set
         * @returns {protocol.Geometry} Geometry instance
         */
        Geometry.create = function create(properties) {
            return new Geometry(properties);
        };

        /**
         * Encodes the specified Geometry message. Does not implicitly {@link protocol.Geometry.verify|verify} messages.
         * @function encode
         * @memberof protocol.Geometry
         * @static
         * @param {protocol.IGeometry} message Geometry message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Geometry.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.voxel != null && Object.hasOwnProperty.call(message, "voxel"))
                writer.uint32(/* id 1, wireType 0 =*/8).uint32(message.voxel);
            if (message.faceName != null && Object.hasOwnProperty.call(message, "faceName"))
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.faceName);
            if (message.at != null && message.at.length) {
                writer.uint32(/* id 3, wireType 2 =*/26).fork();
                for (let i = 0; i < message.at.length; ++i)
                    writer.int32(message.at[i]);
                writer.ldelim();
            }
            if (message.positions != null && Object.hasOwnProperty.call(message, "positions"))
                writer.uint32(/* id 4, wireType 2 =*/34).bytes(message.positions);
            if (message.uvs != null && Object.hasOwnProperty.call(message, "uvs"))
                writer.uint32(/* id 5, wireType 2 =*/42).bytes(message.uvs);
            if (message.indices != null && Object.hasOwnProperty.call(message, "indices"))
                writer.uint32(/* id 6, wireType 2 =*/50).bytes(message.indices);
            if (message.lights != null && Object.hasOwnProperty.call(message, "lights"))
                writer.uint32(/* id 7, wireType 2 =*/58).bytes(message.lights);
            return writer;
        };

        /**
         * Encodes the specified Geometry message, length delimited. Does not implicitly {@link protocol.Geometry.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Geometry
         * @static
         * @param {protocol.IGeometry} message Geometry message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Geometry.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a Geometry message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Geometry
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Geometry} Geometry
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Geometry.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Geometry();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.voxel = reader.uint32();
                        break;
                    }
                case 2: {
                        message.faceName = reader.string();
                        break;
                    }
                case 3: {
                        if (!(message.at && message.at.length))
                            message.at = [];
                        if ((tag & 7) === 2) {
                            let end2 = reader.uint32() + reader.pos;
                            while (reader.pos < end2)
                                message.at.push(reader.int32());
                        } else
                            message.at.push(reader.int32());
                        break;
                    }
                case 4: {
                        message.positions = reader.bytes();
                        break;
                    }
                case 5: {
                        message.uvs = reader.bytes();
                        break;
                    }
                case 6: {
                        message.indices = reader.bytes();
                        break;
                    }
                case 7: {
                        message.lights = reader.bytes();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a Geometry message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Geometry
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Geometry} Geometry
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Geometry.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a Geometry message.
         * @function verify
         * @memberof protocol.Geometry
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Geometry.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            let properties = {};
            if (message.voxel != null && message.hasOwnProperty("voxel"))
                if (!$util.isInteger(message.voxel))
                    return "voxel: integer expected";
            if (message.faceName != null && message.hasOwnProperty("faceName")) {
                properties._faceName = 1;
                if (!$util.isString(message.faceName))
                    return "faceName: string expected";
            }
            if (message.at != null && message.hasOwnProperty("at")) {
                if (!Array.isArray(message.at))
                    return "at: array expected";
                for (let i = 0; i < message.at.length; ++i)
                    if (!$util.isInteger(message.at[i]))
                        return "at: integer[] expected";
            }
            if (message.positions != null && message.hasOwnProperty("positions"))
                if (!(message.positions && typeof message.positions.length === "number" || $util.isString(message.positions)))
                    return "positions: buffer expected";
            if (message.uvs != null && message.hasOwnProperty("uvs"))
                if (!(message.uvs && typeof message.uvs.length === "number" || $util.isString(message.uvs)))
                    return "uvs: buffer expected";
            if (message.indices != null && message.hasOwnProperty("indices"))
                if (!(message.indices && typeof message.indices.length === "number" || $util.isString(message.indices)))
                    return "indices: buffer expected";
            if (message.lights != null && message.hasOwnProperty("lights"))
                if (!(message.lights && typeof message.lights.length === "number" || $util.isString(message.lights)))
                    return "lights: buffer expected";
            return null;
        };

        /**
         * Creates a Geometry message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Geometry
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Geometry} Geometry
         */
        Geometry.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Geometry)
                return object;
            let message = new $root.protocol.Geometry();
            if (object.voxel != null)
                message.voxel = object.voxel >>> 0;
            if (object.faceName != null)
                message.faceName = String(object.faceName);
            if (object.at) {
                if (!Array.isArray(object.at))
                    throw TypeError(".protocol.Geometry.at: array expected");
                message.at = [];
                for (let i = 0; i < object.at.length; ++i)
                    message.at[i] = object.at[i] | 0;
            }
            if (object.positions != null)
                if (typeof object.positions === "string")
                    $util.base64.decode(object.positions, message.positions = $util.newBuffer($util.base64.length(object.positions)), 0);
                else if (object.positions.length >= 0)
                    message.positions = object.positions;
            if (object.uvs != null)
                if (typeof object.uvs === "string")
                    $util.base64.decode(object.uvs, message.uvs = $util.newBuffer($util.base64.length(object.uvs)), 0);
                else if (object.uvs.length >= 0)
                    message.uvs = object.uvs;
            if (object.indices != null)
                if (typeof object.indices === "string")
                    $util.base64.decode(object.indices, message.indices = $util.newBuffer($util.base64.length(object.indices)), 0);
                else if (object.indices.length >= 0)
                    message.indices = object.indices;
            if (object.lights != null)
                if (typeof object.lights === "string")
                    $util.base64.decode(object.lights, message.lights = $util.newBuffer($util.base64.length(object.lights)), 0);
                else if (object.lights.length >= 0)
                    message.lights = object.lights;
            return message;
        };

        /**
         * Creates a plain object from a Geometry message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Geometry
         * @static
         * @param {protocol.Geometry} message Geometry
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Geometry.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.arrays || options.defaults)
                object.at = [];
            if (options.defaults) {
                object.voxel = 0;
                if (options.bytes === String)
                    object.positions = "";
                else {
                    object.positions = [];
                    if (options.bytes !== Array)
                        object.positions = $util.newBuffer(object.positions);
                }
                if (options.bytes === String)
                    object.uvs = "";
                else {
                    object.uvs = [];
                    if (options.bytes !== Array)
                        object.uvs = $util.newBuffer(object.uvs);
                }
                if (options.bytes === String)
                    object.indices = "";
                else {
                    object.indices = [];
                    if (options.bytes !== Array)
                        object.indices = $util.newBuffer(object.indices);
                }
                if (options.bytes === String)
                    object.lights = "";
                else {
                    object.lights = [];
                    if (options.bytes !== Array)
                        object.lights = $util.newBuffer(object.lights);
                }
            }
            if (message.voxel != null && message.hasOwnProperty("voxel"))
                object.voxel = message.voxel;
            if (message.faceName != null && message.hasOwnProperty("faceName")) {
                object.faceName = message.faceName;
                if (options.oneofs)
                    object._faceName = "faceName";
            }
            if (message.at && message.at.length) {
                object.at = [];
                for (let j = 0; j < message.at.length; ++j)
                    object.at[j] = message.at[j];
            }
            if (message.positions != null && message.hasOwnProperty("positions"))
                object.positions = options.bytes === String ? $util.base64.encode(message.positions, 0, message.positions.length) : options.bytes === Array ? Array.prototype.slice.call(message.positions) : message.positions;
            if (message.uvs != null && message.hasOwnProperty("uvs"))
                object.uvs = options.bytes === String ? $util.base64.encode(message.uvs, 0, message.uvs.length) : options.bytes === Array ? Array.prototype.slice.call(message.uvs) : message.uvs;
            if (message.indices != null && message.hasOwnProperty("indices"))
                object.indices = options.bytes === String ? $util.base64.encode(message.indices, 0, message.indices.length) : options.bytes === Array ? Array.prototype.slice.call(message.indices) : message.indices;
            if (message.lights != null && message.hasOwnProperty("lights"))
                object.lights = options.bytes === String ? $util.base64.encode(message.lights, 0, message.lights.length) : options.bytes === Array ? Array.prototype.slice.call(message.lights) : message.lights;
            return object;
        };

        /**
         * Converts this Geometry to JSON.
         * @function toJSON
         * @memberof protocol.Geometry
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Geometry.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Geometry
         * @function getTypeUrl
         * @memberof protocol.Geometry
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Geometry.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Geometry";
        };

        return Geometry;
    })();

    protocol.Mesh = (function() {

        /**
         * Properties of a Mesh.
         * @memberof protocol
         * @interface IMesh
         * @property {number|null} [level] Mesh level
         * @property {Array.<protocol.IGeometry>|null} [geometries] Mesh geometries
         * @property {number|null} [connectivity] Mesh connectivity
         */

        /**
         * Constructs a new Mesh.
         * @memberof protocol
         * @classdesc Represents a Mesh.
         * @implements IMesh
         * @constructor
         * @param {protocol.IMesh=} [properties] Properties to set
         */
        function Mesh(properties) {
            this.geometries = [];
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Mesh level.
         * @member {number} level
         * @memberof protocol.Mesh
         * @instance
         */
        Mesh.prototype.level = 0;

        /**
         * Mesh geometries.
         * @member {Array.<protocol.IGeometry>} geometries
         * @memberof protocol.Mesh
         * @instance
         */
        Mesh.prototype.geometries = $util.emptyArray;

        /**
         * Mesh connectivity.
         * @member {number|null|undefined} connectivity
         * @memberof protocol.Mesh
         * @instance
         */
        Mesh.prototype.connectivity = null;

        // OneOf field names bound to virtual getters and setters
        let $oneOfFields;

        // Virtual OneOf for proto3 optional field
        Object.defineProperty(Mesh.prototype, "_connectivity", {
            get: $util.oneOfGetter($oneOfFields = ["connectivity"]),
            set: $util.oneOfSetter($oneOfFields)
        });

        /**
         * Creates a new Mesh instance using the specified properties.
         * @function create
         * @memberof protocol.Mesh
         * @static
         * @param {protocol.IMesh=} [properties] Properties to set
         * @returns {protocol.Mesh} Mesh instance
         */
        Mesh.create = function create(properties) {
            return new Mesh(properties);
        };

        /**
         * Encodes the specified Mesh message. Does not implicitly {@link protocol.Mesh.verify|verify} messages.
         * @function encode
         * @memberof protocol.Mesh
         * @static
         * @param {protocol.IMesh} message Mesh message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Mesh.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.level != null && Object.hasOwnProperty.call(message, "level"))
                writer.uint32(/* id 1, wireType 0 =*/8).int32(message.level);
            if (message.geometries != null && message.geometries.length)
                for (let i = 0; i < message.geometries.length; ++i)
                    $root.protocol.Geometry.encode(message.geometries[i], writer.uint32(/* id 2, wireType 2 =*/18).fork()).ldelim();
            if (message.connectivity != null && Object.hasOwnProperty.call(message, "connectivity"))
                writer.uint32(/* id 3, wireType 0 =*/24).uint32(message.connectivity);
            return writer;
        };

        /**
         * Encodes the specified Mesh message, length delimited. Does not implicitly {@link protocol.Mesh.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Mesh
         * @static
         * @param {protocol.IMesh} message Mesh message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Mesh.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a Mesh message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Mesh
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Mesh} Mesh
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Mesh.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Mesh();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.level = reader.int32();
                        break;
                    }
                case 2: {
                        if (!(message.geometries && message.geometries.length))
                            message.geometries = [];
                        message.geometries.push($root.protocol.Geometry.decode(reader, reader.uint32()));
                        break;
                    }
                case 3: {
                        message.connectivity = reader.uint32();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a Mesh message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Mesh
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Mesh} Mesh
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Mesh.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a Mesh message.
         * @function verify
         * @memberof protocol.Mesh
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Mesh.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            let properties = {};
            if (message.level != null && message.hasOwnProperty("level"))
                if (!$util.isInteger(message.level))
                    return "level: integer expected";
            if (message.geometries != null && message.hasOwnProperty("geometries")) {
                if (!Array.isArray(message.geometries))
                    return "geometries: array expected";
                for (let i = 0; i < message.geometries.length; ++i) {
                    let error = $root.protocol.Geometry.verify(message.geometries[i]);
                    if (error)
                        return "geometries." + error;
                }
            }
            if (message.connectivity != null && message.hasOwnProperty("connectivity")) {
                properties._connectivity = 1;
                if (!$util.isInteger(message.connectivity))
                    return "connectivity: integer expected";
            }
            return null;
        };

        /**
         * Creates a Mesh message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Mesh
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Mesh} Mesh
         */
        Mesh.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Mesh)
                return object;
            let message = new $root.protocol.Mesh();
            if (object.level != null)
                message.level = object.level | 0;
            if (object.geometries) {
                if (!Array.isArray(object.geometries))
                    throw TypeError(".protocol.Mesh.geometries: array expected");
                message.geometries = [];
                for (let i = 0; i < object.geometries.length; ++i) {
                    if (typeof object.geometries[i] !== "object")
                        throw TypeError(".protocol.Mesh.geometries: object expected");
                    message.geometries[i] = $root.protocol.Geometry.fromObject(object.geometries[i]);
                }
            }
            if (object.connectivity != null)
                message.connectivity = object.connectivity >>> 0;
            return message;
        };

        /**
         * Creates a plain object from a Mesh message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Mesh
         * @static
         * @param {protocol.Mesh} message Mesh
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Mesh.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.arrays || options.defaults)
                object.geometries = [];
            if (options.defaults)
                object.level = 0;
            if (message.level != null && message.hasOwnProperty("level"))
                object.level = message.level;
            if (message.geometries && message.geometries.length) {
                object.geometries = [];
                for (let j = 0; j < message.geometries.length; ++j)
                    object.geometries[j] = $root.protocol.Geometry.toObject(message.geometries[j], options);
            }
            if (message.connectivity != null && message.hasOwnProperty("connectivity")) {
                object.connectivity = message.connectivity;
                if (options.oneofs)
                    object._connectivity = "connectivity";
            }
            return object;
        };

        /**
         * Converts this Mesh to JSON.
         * @function toJSON
         * @memberof protocol.Mesh
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Mesh.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Mesh
         * @function getTypeUrl
         * @memberof protocol.Mesh
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Mesh.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Mesh";
        };

        return Mesh;
    })();

    protocol.Chunk = (function() {

        /**
         * Properties of a Chunk.
         * @memberof protocol
         * @interface IChunk
         * @property {number|null} [x] Chunk x
         * @property {number|null} [z] Chunk z
         * @property {string|null} [id] Chunk id
         * @property {Array.<protocol.IMesh>|null} [meshes] Chunk meshes
         * @property {Uint8Array|null} [voxels] Chunk voxels
         * @property {Uint8Array|null} [lights] Chunk lights
         * @property {Uint8Array|null} [biomeTints] Chunk biomeTints
         * @property {Uint8Array|null} [waterTints] Chunk waterTints
         */

        /**
         * Constructs a new Chunk.
         * @memberof protocol
         * @classdesc Represents a Chunk.
         * @implements IChunk
         * @constructor
         * @param {protocol.IChunk=} [properties] Properties to set
         */
        function Chunk(properties) {
            this.meshes = [];
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Chunk x.
         * @member {number} x
         * @memberof protocol.Chunk
         * @instance
         */
        Chunk.prototype.x = 0;

        /**
         * Chunk z.
         * @member {number} z
         * @memberof protocol.Chunk
         * @instance
         */
        Chunk.prototype.z = 0;

        /**
         * Chunk id.
         * @member {string} id
         * @memberof protocol.Chunk
         * @instance
         */
        Chunk.prototype.id = "";

        /**
         * Chunk meshes.
         * @member {Array.<protocol.IMesh>} meshes
         * @memberof protocol.Chunk
         * @instance
         */
        Chunk.prototype.meshes = $util.emptyArray;

        /**
         * Chunk voxels.
         * @member {Uint8Array} voxels
         * @memberof protocol.Chunk
         * @instance
         */
        Chunk.prototype.voxels = $util.newBuffer([]);

        /**
         * Chunk lights.
         * @member {Uint8Array} lights
         * @memberof protocol.Chunk
         * @instance
         */
        Chunk.prototype.lights = $util.newBuffer([]);

        /**
         * Chunk biomeTints.
         * @member {Uint8Array} biomeTints
         * @memberof protocol.Chunk
         * @instance
         */
        Chunk.prototype.biomeTints = $util.newBuffer([]);

        /**
         * Chunk waterTints.
         * @member {Uint8Array} waterTints
         * @memberof protocol.Chunk
         * @instance
         */
        Chunk.prototype.waterTints = $util.newBuffer([]);

        /**
         * Creates a new Chunk instance using the specified properties.
         * @function create
         * @memberof protocol.Chunk
         * @static
         * @param {protocol.IChunk=} [properties] Properties to set
         * @returns {protocol.Chunk} Chunk instance
         */
        Chunk.create = function create(properties) {
            return new Chunk(properties);
        };

        /**
         * Encodes the specified Chunk message. Does not implicitly {@link protocol.Chunk.verify|verify} messages.
         * @function encode
         * @memberof protocol.Chunk
         * @static
         * @param {protocol.IChunk} message Chunk message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Chunk.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.x != null && Object.hasOwnProperty.call(message, "x"))
                writer.uint32(/* id 1, wireType 0 =*/8).int32(message.x);
            if (message.z != null && Object.hasOwnProperty.call(message, "z"))
                writer.uint32(/* id 2, wireType 0 =*/16).int32(message.z);
            if (message.id != null && Object.hasOwnProperty.call(message, "id"))
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.id);
            if (message.meshes != null && message.meshes.length)
                for (let i = 0; i < message.meshes.length; ++i)
                    $root.protocol.Mesh.encode(message.meshes[i], writer.uint32(/* id 4, wireType 2 =*/34).fork()).ldelim();
            if (message.voxels != null && Object.hasOwnProperty.call(message, "voxels"))
                writer.uint32(/* id 5, wireType 2 =*/42).bytes(message.voxels);
            if (message.lights != null && Object.hasOwnProperty.call(message, "lights"))
                writer.uint32(/* id 6, wireType 2 =*/50).bytes(message.lights);
            if (message.biomeTints != null && Object.hasOwnProperty.call(message, "biomeTints"))
                writer.uint32(/* id 7, wireType 2 =*/58).bytes(message.biomeTints);
            if (message.waterTints != null && Object.hasOwnProperty.call(message, "waterTints"))
                writer.uint32(/* id 8, wireType 2 =*/66).bytes(message.waterTints);
            return writer;
        };

        /**
         * Encodes the specified Chunk message, length delimited. Does not implicitly {@link protocol.Chunk.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Chunk
         * @static
         * @param {protocol.IChunk} message Chunk message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Chunk.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a Chunk message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Chunk
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Chunk} Chunk
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Chunk.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Chunk();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.x = reader.int32();
                        break;
                    }
                case 2: {
                        message.z = reader.int32();
                        break;
                    }
                case 3: {
                        message.id = reader.string();
                        break;
                    }
                case 4: {
                        if (!(message.meshes && message.meshes.length))
                            message.meshes = [];
                        message.meshes.push($root.protocol.Mesh.decode(reader, reader.uint32()));
                        break;
                    }
                case 5: {
                        message.voxels = reader.bytes();
                        break;
                    }
                case 6: {
                        message.lights = reader.bytes();
                        break;
                    }
                case 7: {
                        message.biomeTints = reader.bytes();
                        break;
                    }
                case 8: {
                        message.waterTints = reader.bytes();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a Chunk message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Chunk
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Chunk} Chunk
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Chunk.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a Chunk message.
         * @function verify
         * @memberof protocol.Chunk
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Chunk.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.x != null && message.hasOwnProperty("x"))
                if (!$util.isInteger(message.x))
                    return "x: integer expected";
            if (message.z != null && message.hasOwnProperty("z"))
                if (!$util.isInteger(message.z))
                    return "z: integer expected";
            if (message.id != null && message.hasOwnProperty("id"))
                if (!$util.isString(message.id))
                    return "id: string expected";
            if (message.meshes != null && message.hasOwnProperty("meshes")) {
                if (!Array.isArray(message.meshes))
                    return "meshes: array expected";
                for (let i = 0; i < message.meshes.length; ++i) {
                    let error = $root.protocol.Mesh.verify(message.meshes[i]);
                    if (error)
                        return "meshes." + error;
                }
            }
            if (message.voxels != null && message.hasOwnProperty("voxels"))
                if (!(message.voxels && typeof message.voxels.length === "number" || $util.isString(message.voxels)))
                    return "voxels: buffer expected";
            if (message.lights != null && message.hasOwnProperty("lights"))
                if (!(message.lights && typeof message.lights.length === "number" || $util.isString(message.lights)))
                    return "lights: buffer expected";
            if (message.biomeTints != null && message.hasOwnProperty("biomeTints"))
                if (!(message.biomeTints && typeof message.biomeTints.length === "number" || $util.isString(message.biomeTints)))
                    return "biomeTints: buffer expected";
            if (message.waterTints != null && message.hasOwnProperty("waterTints"))
                if (!(message.waterTints && typeof message.waterTints.length === "number" || $util.isString(message.waterTints)))
                    return "waterTints: buffer expected";
            return null;
        };

        /**
         * Creates a Chunk message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Chunk
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Chunk} Chunk
         */
        Chunk.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Chunk)
                return object;
            let message = new $root.protocol.Chunk();
            if (object.x != null)
                message.x = object.x | 0;
            if (object.z != null)
                message.z = object.z | 0;
            if (object.id != null)
                message.id = String(object.id);
            if (object.meshes) {
                if (!Array.isArray(object.meshes))
                    throw TypeError(".protocol.Chunk.meshes: array expected");
                message.meshes = [];
                for (let i = 0; i < object.meshes.length; ++i) {
                    if (typeof object.meshes[i] !== "object")
                        throw TypeError(".protocol.Chunk.meshes: object expected");
                    message.meshes[i] = $root.protocol.Mesh.fromObject(object.meshes[i]);
                }
            }
            if (object.voxels != null)
                if (typeof object.voxels === "string")
                    $util.base64.decode(object.voxels, message.voxels = $util.newBuffer($util.base64.length(object.voxels)), 0);
                else if (object.voxels.length >= 0)
                    message.voxels = object.voxels;
            if (object.lights != null)
                if (typeof object.lights === "string")
                    $util.base64.decode(object.lights, message.lights = $util.newBuffer($util.base64.length(object.lights)), 0);
                else if (object.lights.length >= 0)
                    message.lights = object.lights;
            if (object.biomeTints != null)
                if (typeof object.biomeTints === "string")
                    $util.base64.decode(object.biomeTints, message.biomeTints = $util.newBuffer($util.base64.length(object.biomeTints)), 0);
                else if (object.biomeTints.length >= 0)
                    message.biomeTints = object.biomeTints;
            if (object.waterTints != null)
                if (typeof object.waterTints === "string")
                    $util.base64.decode(object.waterTints, message.waterTints = $util.newBuffer($util.base64.length(object.waterTints)), 0);
                else if (object.waterTints.length >= 0)
                    message.waterTints = object.waterTints;
            return message;
        };

        /**
         * Creates a plain object from a Chunk message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Chunk
         * @static
         * @param {protocol.Chunk} message Chunk
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Chunk.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.arrays || options.defaults)
                object.meshes = [];
            if (options.defaults) {
                object.x = 0;
                object.z = 0;
                object.id = "";
                if (options.bytes === String)
                    object.voxels = "";
                else {
                    object.voxels = [];
                    if (options.bytes !== Array)
                        object.voxels = $util.newBuffer(object.voxels);
                }
                if (options.bytes === String)
                    object.lights = "";
                else {
                    object.lights = [];
                    if (options.bytes !== Array)
                        object.lights = $util.newBuffer(object.lights);
                }
                if (options.bytes === String)
                    object.biomeTints = "";
                else {
                    object.biomeTints = [];
                    if (options.bytes !== Array)
                        object.biomeTints = $util.newBuffer(object.biomeTints);
                }
                if (options.bytes === String)
                    object.waterTints = "";
                else {
                    object.waterTints = [];
                    if (options.bytes !== Array)
                        object.waterTints = $util.newBuffer(object.waterTints);
                }
            }
            if (message.x != null && message.hasOwnProperty("x"))
                object.x = message.x;
            if (message.z != null && message.hasOwnProperty("z"))
                object.z = message.z;
            if (message.id != null && message.hasOwnProperty("id"))
                object.id = message.id;
            if (message.meshes && message.meshes.length) {
                object.meshes = [];
                for (let j = 0; j < message.meshes.length; ++j)
                    object.meshes[j] = $root.protocol.Mesh.toObject(message.meshes[j], options);
            }
            if (message.voxels != null && message.hasOwnProperty("voxels"))
                object.voxels = options.bytes === String ? $util.base64.encode(message.voxels, 0, message.voxels.length) : options.bytes === Array ? Array.prototype.slice.call(message.voxels) : message.voxels;
            if (message.lights != null && message.hasOwnProperty("lights"))
                object.lights = options.bytes === String ? $util.base64.encode(message.lights, 0, message.lights.length) : options.bytes === Array ? Array.prototype.slice.call(message.lights) : message.lights;
            if (message.biomeTints != null && message.hasOwnProperty("biomeTints"))
                object.biomeTints = options.bytes === String ? $util.base64.encode(message.biomeTints, 0, message.biomeTints.length) : options.bytes === Array ? Array.prototype.slice.call(message.biomeTints) : message.biomeTints;
            if (message.waterTints != null && message.hasOwnProperty("waterTints"))
                object.waterTints = options.bytes === String ? $util.base64.encode(message.waterTints, 0, message.waterTints.length) : options.bytes === Array ? Array.prototype.slice.call(message.waterTints) : message.waterTints;
            return object;
        };

        /**
         * Converts this Chunk to JSON.
         * @function toJSON
         * @memberof protocol.Chunk
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Chunk.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Chunk
         * @function getTypeUrl
         * @memberof protocol.Chunk
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Chunk.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Chunk";
        };

        return Chunk;
    })();

    protocol.Peer = (function() {

        /**
         * Properties of a Peer.
         * @memberof protocol
         * @interface IPeer
         * @property {string|null} [id] Peer id
         * @property {string|null} [username] Peer username
         * @property {string|null} [metadata] Peer metadata
         */

        /**
         * Constructs a new Peer.
         * @memberof protocol
         * @classdesc Represents a Peer.
         * @implements IPeer
         * @constructor
         * @param {protocol.IPeer=} [properties] Properties to set
         */
        function Peer(properties) {
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Peer id.
         * @member {string} id
         * @memberof protocol.Peer
         * @instance
         */
        Peer.prototype.id = "";

        /**
         * Peer username.
         * @member {string} username
         * @memberof protocol.Peer
         * @instance
         */
        Peer.prototype.username = "";

        /**
         * Peer metadata.
         * @member {string} metadata
         * @memberof protocol.Peer
         * @instance
         */
        Peer.prototype.metadata = "";

        /**
         * Creates a new Peer instance using the specified properties.
         * @function create
         * @memberof protocol.Peer
         * @static
         * @param {protocol.IPeer=} [properties] Properties to set
         * @returns {protocol.Peer} Peer instance
         */
        Peer.create = function create(properties) {
            return new Peer(properties);
        };

        /**
         * Encodes the specified Peer message. Does not implicitly {@link protocol.Peer.verify|verify} messages.
         * @function encode
         * @memberof protocol.Peer
         * @static
         * @param {protocol.IPeer} message Peer message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Peer.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.id != null && Object.hasOwnProperty.call(message, "id"))
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.id);
            if (message.username != null && Object.hasOwnProperty.call(message, "username"))
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.username);
            if (message.metadata != null && Object.hasOwnProperty.call(message, "metadata"))
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.metadata);
            return writer;
        };

        /**
         * Encodes the specified Peer message, length delimited. Does not implicitly {@link protocol.Peer.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Peer
         * @static
         * @param {protocol.IPeer} message Peer message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Peer.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a Peer message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Peer
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Peer} Peer
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Peer.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Peer();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.id = reader.string();
                        break;
                    }
                case 2: {
                        message.username = reader.string();
                        break;
                    }
                case 3: {
                        message.metadata = reader.string();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a Peer message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Peer
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Peer} Peer
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Peer.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a Peer message.
         * @function verify
         * @memberof protocol.Peer
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Peer.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.id != null && message.hasOwnProperty("id"))
                if (!$util.isString(message.id))
                    return "id: string expected";
            if (message.username != null && message.hasOwnProperty("username"))
                if (!$util.isString(message.username))
                    return "username: string expected";
            if (message.metadata != null && message.hasOwnProperty("metadata"))
                if (!$util.isString(message.metadata))
                    return "metadata: string expected";
            return null;
        };

        /**
         * Creates a Peer message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Peer
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Peer} Peer
         */
        Peer.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Peer)
                return object;
            let message = new $root.protocol.Peer();
            if (object.id != null)
                message.id = String(object.id);
            if (object.username != null)
                message.username = String(object.username);
            if (object.metadata != null)
                message.metadata = String(object.metadata);
            return message;
        };

        /**
         * Creates a plain object from a Peer message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Peer
         * @static
         * @param {protocol.Peer} message Peer
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Peer.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.defaults) {
                object.id = "";
                object.username = "";
                object.metadata = "";
            }
            if (message.id != null && message.hasOwnProperty("id"))
                object.id = message.id;
            if (message.username != null && message.hasOwnProperty("username"))
                object.username = message.username;
            if (message.metadata != null && message.hasOwnProperty("metadata"))
                object.metadata = message.metadata;
            return object;
        };

        /**
         * Converts this Peer to JSON.
         * @function toJSON
         * @memberof protocol.Peer
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Peer.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Peer
         * @function getTypeUrl
         * @memberof protocol.Peer
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Peer.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Peer";
        };

        return Peer;
    })();

    protocol.Entity = (function() {

        /**
         * Properties of an Entity.
         * @memberof protocol
         * @interface IEntity
         * @property {protocol.Entity.Operation|null} [operation] Entity operation
         * @property {string|null} [id] Entity id
         * @property {string|null} [type] Entity type
         * @property {string|null} [metadata] Entity metadata
         * @property {Uint8Array|null} [motion] Entity motion
         */

        /**
         * Constructs a new Entity.
         * @memberof protocol
         * @classdesc Represents an Entity.
         * @implements IEntity
         * @constructor
         * @param {protocol.IEntity=} [properties] Properties to set
         */
        function Entity(properties) {
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Entity operation.
         * @member {protocol.Entity.Operation} operation
         * @memberof protocol.Entity
         * @instance
         */
        Entity.prototype.operation = 0;

        /**
         * Entity id.
         * @member {string} id
         * @memberof protocol.Entity
         * @instance
         */
        Entity.prototype.id = "";

        /**
         * Entity type.
         * @member {string} type
         * @memberof protocol.Entity
         * @instance
         */
        Entity.prototype.type = "";

        /**
         * Entity metadata.
         * @member {string} metadata
         * @memberof protocol.Entity
         * @instance
         */
        Entity.prototype.metadata = "";

        /**
         * Entity motion.
         * @member {Uint8Array|null|undefined} motion
         * @memberof protocol.Entity
         * @instance
         */
        Entity.prototype.motion = null;

        // OneOf field names bound to virtual getters and setters
        let $oneOfFields;

        // Virtual OneOf for proto3 optional field
        Object.defineProperty(Entity.prototype, "_motion", {
            get: $util.oneOfGetter($oneOfFields = ["motion"]),
            set: $util.oneOfSetter($oneOfFields)
        });

        /**
         * Creates a new Entity instance using the specified properties.
         * @function create
         * @memberof protocol.Entity
         * @static
         * @param {protocol.IEntity=} [properties] Properties to set
         * @returns {protocol.Entity} Entity instance
         */
        Entity.create = function create(properties) {
            return new Entity(properties);
        };

        /**
         * Encodes the specified Entity message. Does not implicitly {@link protocol.Entity.verify|verify} messages.
         * @function encode
         * @memberof protocol.Entity
         * @static
         * @param {protocol.IEntity} message Entity message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Entity.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.operation != null && Object.hasOwnProperty.call(message, "operation"))
                writer.uint32(/* id 1, wireType 0 =*/8).int32(message.operation);
            if (message.id != null && Object.hasOwnProperty.call(message, "id"))
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.id);
            if (message.type != null && Object.hasOwnProperty.call(message, "type"))
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.type);
            if (message.metadata != null && Object.hasOwnProperty.call(message, "metadata"))
                writer.uint32(/* id 4, wireType 2 =*/34).string(message.metadata);
            if (message.motion != null && Object.hasOwnProperty.call(message, "motion"))
                writer.uint32(/* id 5, wireType 2 =*/42).bytes(message.motion);
            return writer;
        };

        /**
         * Encodes the specified Entity message, length delimited. Does not implicitly {@link protocol.Entity.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Entity
         * @static
         * @param {protocol.IEntity} message Entity message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Entity.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes an Entity message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Entity
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Entity} Entity
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Entity.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Entity();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.operation = reader.int32();
                        break;
                    }
                case 2: {
                        message.id = reader.string();
                        break;
                    }
                case 3: {
                        message.type = reader.string();
                        break;
                    }
                case 4: {
                        message.metadata = reader.string();
                        break;
                    }
                case 5: {
                        message.motion = reader.bytes();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes an Entity message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Entity
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Entity} Entity
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Entity.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies an Entity message.
         * @function verify
         * @memberof protocol.Entity
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Entity.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            let properties = {};
            if (message.operation != null && message.hasOwnProperty("operation"))
                switch (message.operation) {
                default:
                    return "operation: enum value expected";
                case 0:
                case 1:
                case 2:
                case 3:
                    break;
                }
            if (message.id != null && message.hasOwnProperty("id"))
                if (!$util.isString(message.id))
                    return "id: string expected";
            if (message.type != null && message.hasOwnProperty("type"))
                if (!$util.isString(message.type))
                    return "type: string expected";
            if (message.metadata != null && message.hasOwnProperty("metadata"))
                if (!$util.isString(message.metadata))
                    return "metadata: string expected";
            if (message.motion != null && message.hasOwnProperty("motion")) {
                properties._motion = 1;
                if (!(message.motion && typeof message.motion.length === "number" || $util.isString(message.motion)))
                    return "motion: buffer expected";
            }
            return null;
        };

        /**
         * Creates an Entity message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Entity
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Entity} Entity
         */
        Entity.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Entity)
                return object;
            let message = new $root.protocol.Entity();
            switch (object.operation) {
            default:
                if (typeof object.operation === "number") {
                    message.operation = object.operation;
                    break;
                }
                break;
            case "CREATE":
            case 0:
                message.operation = 0;
                break;
            case "DELETE":
            case 1:
                message.operation = 1;
                break;
            case "UPDATE":
            case 2:
                message.operation = 2;
                break;
            case "OUT_OF_RANGE":
            case 3:
                message.operation = 3;
                break;
            }
            if (object.id != null)
                message.id = String(object.id);
            if (object.type != null)
                message.type = String(object.type);
            if (object.metadata != null)
                message.metadata = String(object.metadata);
            if (object.motion != null)
                if (typeof object.motion === "string")
                    $util.base64.decode(object.motion, message.motion = $util.newBuffer($util.base64.length(object.motion)), 0);
                else if (object.motion.length >= 0)
                    message.motion = object.motion;
            return message;
        };

        /**
         * Creates a plain object from an Entity message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Entity
         * @static
         * @param {protocol.Entity} message Entity
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Entity.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.defaults) {
                object.operation = options.enums === String ? "CREATE" : 0;
                object.id = "";
                object.type = "";
                object.metadata = "";
            }
            if (message.operation != null && message.hasOwnProperty("operation"))
                object.operation = options.enums === String ? $root.protocol.Entity.Operation[message.operation] === undefined ? message.operation : $root.protocol.Entity.Operation[message.operation] : message.operation;
            if (message.id != null && message.hasOwnProperty("id"))
                object.id = message.id;
            if (message.type != null && message.hasOwnProperty("type"))
                object.type = message.type;
            if (message.metadata != null && message.hasOwnProperty("metadata"))
                object.metadata = message.metadata;
            if (message.motion != null && message.hasOwnProperty("motion")) {
                object.motion = options.bytes === String ? $util.base64.encode(message.motion, 0, message.motion.length) : options.bytes === Array ? Array.prototype.slice.call(message.motion) : message.motion;
                if (options.oneofs)
                    object._motion = "motion";
            }
            return object;
        };

        /**
         * Converts this Entity to JSON.
         * @function toJSON
         * @memberof protocol.Entity
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Entity.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Entity
         * @function getTypeUrl
         * @memberof protocol.Entity
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Entity.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Entity";
        };

        /**
         * Operation enum.
         * @name protocol.Entity.Operation
         * @enum {number}
         * @property {number} CREATE=0 CREATE value
         * @property {number} DELETE=1 DELETE value
         * @property {number} UPDATE=2 UPDATE value
         * @property {number} OUT_OF_RANGE=3 OUT_OF_RANGE value
         */
        Entity.Operation = (function() {
            const valuesById = {}, values = Object.create(valuesById);
            values[valuesById[0] = "CREATE"] = 0;
            values[valuesById[1] = "DELETE"] = 1;
            values[valuesById[2] = "UPDATE"] = 2;
            values[valuesById[3] = "OUT_OF_RANGE"] = 3;
            return values;
        })();

        return Entity;
    })();

    protocol.Event = (function() {

        /**
         * Properties of an Event.
         * @memberof protocol
         * @interface IEvent
         * @property {string|null} [name] Event name
         * @property {string|null} [payload] Event payload
         */

        /**
         * Constructs a new Event.
         * @memberof protocol
         * @classdesc Represents an Event.
         * @implements IEvent
         * @constructor
         * @param {protocol.IEvent=} [properties] Properties to set
         */
        function Event(properties) {
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Event name.
         * @member {string} name
         * @memberof protocol.Event
         * @instance
         */
        Event.prototype.name = "";

        /**
         * Event payload.
         * @member {string} payload
         * @memberof protocol.Event
         * @instance
         */
        Event.prototype.payload = "";

        /**
         * Creates a new Event instance using the specified properties.
         * @function create
         * @memberof protocol.Event
         * @static
         * @param {protocol.IEvent=} [properties] Properties to set
         * @returns {protocol.Event} Event instance
         */
        Event.create = function create(properties) {
            return new Event(properties);
        };

        /**
         * Encodes the specified Event message. Does not implicitly {@link protocol.Event.verify|verify} messages.
         * @function encode
         * @memberof protocol.Event
         * @static
         * @param {protocol.IEvent} message Event message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Event.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.name != null && Object.hasOwnProperty.call(message, "name"))
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.name);
            if (message.payload != null && Object.hasOwnProperty.call(message, "payload"))
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.payload);
            return writer;
        };

        /**
         * Encodes the specified Event message, length delimited. Does not implicitly {@link protocol.Event.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Event
         * @static
         * @param {protocol.IEvent} message Event message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Event.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes an Event message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Event
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Event} Event
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Event.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Event();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.name = reader.string();
                        break;
                    }
                case 2: {
                        message.payload = reader.string();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes an Event message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Event
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Event} Event
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Event.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies an Event message.
         * @function verify
         * @memberof protocol.Event
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Event.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.name != null && message.hasOwnProperty("name"))
                if (!$util.isString(message.name))
                    return "name: string expected";
            if (message.payload != null && message.hasOwnProperty("payload"))
                if (!$util.isString(message.payload))
                    return "payload: string expected";
            return null;
        };

        /**
         * Creates an Event message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Event
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Event} Event
         */
        Event.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Event)
                return object;
            let message = new $root.protocol.Event();
            if (object.name != null)
                message.name = String(object.name);
            if (object.payload != null)
                message.payload = String(object.payload);
            return message;
        };

        /**
         * Creates a plain object from an Event message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Event
         * @static
         * @param {protocol.Event} message Event
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Event.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.defaults) {
                object.name = "";
                object.payload = "";
            }
            if (message.name != null && message.hasOwnProperty("name"))
                object.name = message.name;
            if (message.payload != null && message.hasOwnProperty("payload"))
                object.payload = message.payload;
            return object;
        };

        /**
         * Converts this Event to JSON.
         * @function toJSON
         * @memberof protocol.Event
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Event.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Event
         * @function getTypeUrl
         * @memberof protocol.Event
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Event.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Event";
        };

        return Event;
    })();

    protocol.Method = (function() {

        /**
         * Properties of a Method.
         * @memberof protocol
         * @interface IMethod
         * @property {string|null} [name] Method name
         * @property {string|null} [payload] Method payload
         */

        /**
         * Constructs a new Method.
         * @memberof protocol
         * @classdesc Represents a Method.
         * @implements IMethod
         * @constructor
         * @param {protocol.IMethod=} [properties] Properties to set
         */
        function Method(properties) {
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Method name.
         * @member {string} name
         * @memberof protocol.Method
         * @instance
         */
        Method.prototype.name = "";

        /**
         * Method payload.
         * @member {string} payload
         * @memberof protocol.Method
         * @instance
         */
        Method.prototype.payload = "";

        /**
         * Creates a new Method instance using the specified properties.
         * @function create
         * @memberof protocol.Method
         * @static
         * @param {protocol.IMethod=} [properties] Properties to set
         * @returns {protocol.Method} Method instance
         */
        Method.create = function create(properties) {
            return new Method(properties);
        };

        /**
         * Encodes the specified Method message. Does not implicitly {@link protocol.Method.verify|verify} messages.
         * @function encode
         * @memberof protocol.Method
         * @static
         * @param {protocol.IMethod} message Method message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Method.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.name != null && Object.hasOwnProperty.call(message, "name"))
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.name);
            if (message.payload != null && Object.hasOwnProperty.call(message, "payload"))
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.payload);
            return writer;
        };

        /**
         * Encodes the specified Method message, length delimited. Does not implicitly {@link protocol.Method.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Method
         * @static
         * @param {protocol.IMethod} message Method message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Method.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a Method message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Method
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Method} Method
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Method.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Method();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.name = reader.string();
                        break;
                    }
                case 2: {
                        message.payload = reader.string();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a Method message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Method
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Method} Method
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Method.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a Method message.
         * @function verify
         * @memberof protocol.Method
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Method.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.name != null && message.hasOwnProperty("name"))
                if (!$util.isString(message.name))
                    return "name: string expected";
            if (message.payload != null && message.hasOwnProperty("payload"))
                if (!$util.isString(message.payload))
                    return "payload: string expected";
            return null;
        };

        /**
         * Creates a Method message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Method
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Method} Method
         */
        Method.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Method)
                return object;
            let message = new $root.protocol.Method();
            if (object.name != null)
                message.name = String(object.name);
            if (object.payload != null)
                message.payload = String(object.payload);
            return message;
        };

        /**
         * Creates a plain object from a Method message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Method
         * @static
         * @param {protocol.Method} message Method
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Method.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.defaults) {
                object.name = "";
                object.payload = "";
            }
            if (message.name != null && message.hasOwnProperty("name"))
                object.name = message.name;
            if (message.payload != null && message.hasOwnProperty("payload"))
                object.payload = message.payload;
            return object;
        };

        /**
         * Converts this Method to JSON.
         * @function toJSON
         * @memberof protocol.Method
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Method.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Method
         * @function getTypeUrl
         * @memberof protocol.Method
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Method.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Method";
        };

        return Method;
    })();

    protocol.Update = (function() {

        /**
         * Properties of an Update.
         * @memberof protocol
         * @interface IUpdate
         * @property {number|null} [vx] Update vx
         * @property {number|null} [vy] Update vy
         * @property {number|null} [vz] Update vz
         * @property {number|null} [voxel] Update voxel
         * @property {number|null} [light] Update light
         */

        /**
         * Constructs a new Update.
         * @memberof protocol
         * @classdesc Represents an Update.
         * @implements IUpdate
         * @constructor
         * @param {protocol.IUpdate=} [properties] Properties to set
         */
        function Update(properties) {
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Update vx.
         * @member {number} vx
         * @memberof protocol.Update
         * @instance
         */
        Update.prototype.vx = 0;

        /**
         * Update vy.
         * @member {number} vy
         * @memberof protocol.Update
         * @instance
         */
        Update.prototype.vy = 0;

        /**
         * Update vz.
         * @member {number} vz
         * @memberof protocol.Update
         * @instance
         */
        Update.prototype.vz = 0;

        /**
         * Update voxel.
         * @member {number} voxel
         * @memberof protocol.Update
         * @instance
         */
        Update.prototype.voxel = 0;

        /**
         * Update light.
         * @member {number} light
         * @memberof protocol.Update
         * @instance
         */
        Update.prototype.light = 0;

        /**
         * Creates a new Update instance using the specified properties.
         * @function create
         * @memberof protocol.Update
         * @static
         * @param {protocol.IUpdate=} [properties] Properties to set
         * @returns {protocol.Update} Update instance
         */
        Update.create = function create(properties) {
            return new Update(properties);
        };

        /**
         * Encodes the specified Update message. Does not implicitly {@link protocol.Update.verify|verify} messages.
         * @function encode
         * @memberof protocol.Update
         * @static
         * @param {protocol.IUpdate} message Update message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Update.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.vx != null && Object.hasOwnProperty.call(message, "vx"))
                writer.uint32(/* id 1, wireType 0 =*/8).int32(message.vx);
            if (message.vy != null && Object.hasOwnProperty.call(message, "vy"))
                writer.uint32(/* id 2, wireType 0 =*/16).int32(message.vy);
            if (message.vz != null && Object.hasOwnProperty.call(message, "vz"))
                writer.uint32(/* id 3, wireType 0 =*/24).int32(message.vz);
            if (message.voxel != null && Object.hasOwnProperty.call(message, "voxel"))
                writer.uint32(/* id 4, wireType 0 =*/32).uint32(message.voxel);
            if (message.light != null && Object.hasOwnProperty.call(message, "light"))
                writer.uint32(/* id 5, wireType 0 =*/40).uint32(message.light);
            return writer;
        };

        /**
         * Encodes the specified Update message, length delimited. Does not implicitly {@link protocol.Update.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Update
         * @static
         * @param {protocol.IUpdate} message Update message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Update.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes an Update message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Update
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Update} Update
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Update.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Update();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.vx = reader.int32();
                        break;
                    }
                case 2: {
                        message.vy = reader.int32();
                        break;
                    }
                case 3: {
                        message.vz = reader.int32();
                        break;
                    }
                case 4: {
                        message.voxel = reader.uint32();
                        break;
                    }
                case 5: {
                        message.light = reader.uint32();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes an Update message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Update
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Update} Update
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Update.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies an Update message.
         * @function verify
         * @memberof protocol.Update
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Update.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.vx != null && message.hasOwnProperty("vx"))
                if (!$util.isInteger(message.vx))
                    return "vx: integer expected";
            if (message.vy != null && message.hasOwnProperty("vy"))
                if (!$util.isInteger(message.vy))
                    return "vy: integer expected";
            if (message.vz != null && message.hasOwnProperty("vz"))
                if (!$util.isInteger(message.vz))
                    return "vz: integer expected";
            if (message.voxel != null && message.hasOwnProperty("voxel"))
                if (!$util.isInteger(message.voxel))
                    return "voxel: integer expected";
            if (message.light != null && message.hasOwnProperty("light"))
                if (!$util.isInteger(message.light))
                    return "light: integer expected";
            return null;
        };

        /**
         * Creates an Update message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Update
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Update} Update
         */
        Update.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Update)
                return object;
            let message = new $root.protocol.Update();
            if (object.vx != null)
                message.vx = object.vx | 0;
            if (object.vy != null)
                message.vy = object.vy | 0;
            if (object.vz != null)
                message.vz = object.vz | 0;
            if (object.voxel != null)
                message.voxel = object.voxel >>> 0;
            if (object.light != null)
                message.light = object.light >>> 0;
            return message;
        };

        /**
         * Creates a plain object from an Update message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Update
         * @static
         * @param {protocol.Update} message Update
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Update.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.defaults) {
                object.vx = 0;
                object.vy = 0;
                object.vz = 0;
                object.voxel = 0;
                object.light = 0;
            }
            if (message.vx != null && message.hasOwnProperty("vx"))
                object.vx = message.vx;
            if (message.vy != null && message.hasOwnProperty("vy"))
                object.vy = message.vy;
            if (message.vz != null && message.hasOwnProperty("vz"))
                object.vz = message.vz;
            if (message.voxel != null && message.hasOwnProperty("voxel"))
                object.voxel = message.voxel;
            if (message.light != null && message.hasOwnProperty("light"))
                object.light = message.light;
            return object;
        };

        /**
         * Converts this Update to JSON.
         * @function toJSON
         * @memberof protocol.Update
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Update.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Update
         * @function getTypeUrl
         * @memberof protocol.Update
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Update.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Update";
        };

        return Update;
    })();

    protocol.BulkUpdate = (function() {

        /**
         * Properties of a BulkUpdate.
         * @memberof protocol
         * @interface IBulkUpdate
         * @property {Array.<number>|null} [vx] BulkUpdate vx
         * @property {Array.<number>|null} [vy] BulkUpdate vy
         * @property {Array.<number>|null} [vz] BulkUpdate vz
         * @property {Array.<number>|null} [voxels] BulkUpdate voxels
         * @property {Array.<number>|null} [lights] BulkUpdate lights
         */

        /**
         * Constructs a new BulkUpdate.
         * @memberof protocol
         * @classdesc Represents a BulkUpdate.
         * @implements IBulkUpdate
         * @constructor
         * @param {protocol.IBulkUpdate=} [properties] Properties to set
         */
        function BulkUpdate(properties) {
            this.vx = [];
            this.vy = [];
            this.vz = [];
            this.voxels = [];
            this.lights = [];
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * BulkUpdate vx.
         * @member {Array.<number>} vx
         * @memberof protocol.BulkUpdate
         * @instance
         */
        BulkUpdate.prototype.vx = $util.emptyArray;

        /**
         * BulkUpdate vy.
         * @member {Array.<number>} vy
         * @memberof protocol.BulkUpdate
         * @instance
         */
        BulkUpdate.prototype.vy = $util.emptyArray;

        /**
         * BulkUpdate vz.
         * @member {Array.<number>} vz
         * @memberof protocol.BulkUpdate
         * @instance
         */
        BulkUpdate.prototype.vz = $util.emptyArray;

        /**
         * BulkUpdate voxels.
         * @member {Array.<number>} voxels
         * @memberof protocol.BulkUpdate
         * @instance
         */
        BulkUpdate.prototype.voxels = $util.emptyArray;

        /**
         * BulkUpdate lights.
         * @member {Array.<number>} lights
         * @memberof protocol.BulkUpdate
         * @instance
         */
        BulkUpdate.prototype.lights = $util.emptyArray;

        /**
         * Creates a new BulkUpdate instance using the specified properties.
         * @function create
         * @memberof protocol.BulkUpdate
         * @static
         * @param {protocol.IBulkUpdate=} [properties] Properties to set
         * @returns {protocol.BulkUpdate} BulkUpdate instance
         */
        BulkUpdate.create = function create(properties) {
            return new BulkUpdate(properties);
        };

        /**
         * Encodes the specified BulkUpdate message. Does not implicitly {@link protocol.BulkUpdate.verify|verify} messages.
         * @function encode
         * @memberof protocol.BulkUpdate
         * @static
         * @param {protocol.IBulkUpdate} message BulkUpdate message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        BulkUpdate.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.vx != null && message.vx.length) {
                writer.uint32(/* id 1, wireType 2 =*/10).fork();
                for (let i = 0; i < message.vx.length; ++i)
                    writer.int32(message.vx[i]);
                writer.ldelim();
            }
            if (message.vy != null && message.vy.length) {
                writer.uint32(/* id 2, wireType 2 =*/18).fork();
                for (let i = 0; i < message.vy.length; ++i)
                    writer.int32(message.vy[i]);
                writer.ldelim();
            }
            if (message.vz != null && message.vz.length) {
                writer.uint32(/* id 3, wireType 2 =*/26).fork();
                for (let i = 0; i < message.vz.length; ++i)
                    writer.int32(message.vz[i]);
                writer.ldelim();
            }
            if (message.voxels != null && message.voxels.length) {
                writer.uint32(/* id 4, wireType 2 =*/34).fork();
                for (let i = 0; i < message.voxels.length; ++i)
                    writer.uint32(message.voxels[i]);
                writer.ldelim();
            }
            if (message.lights != null && message.lights.length) {
                writer.uint32(/* id 5, wireType 2 =*/42).fork();
                for (let i = 0; i < message.lights.length; ++i)
                    writer.uint32(message.lights[i]);
                writer.ldelim();
            }
            return writer;
        };

        /**
         * Encodes the specified BulkUpdate message, length delimited. Does not implicitly {@link protocol.BulkUpdate.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.BulkUpdate
         * @static
         * @param {protocol.IBulkUpdate} message BulkUpdate message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        BulkUpdate.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a BulkUpdate message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.BulkUpdate
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.BulkUpdate} BulkUpdate
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        BulkUpdate.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.BulkUpdate();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        if (!(message.vx && message.vx.length))
                            message.vx = [];
                        if ((tag & 7) === 2) {
                            let end2 = reader.uint32() + reader.pos;
                            while (reader.pos < end2)
                                message.vx.push(reader.int32());
                        } else
                            message.vx.push(reader.int32());
                        break;
                    }
                case 2: {
                        if (!(message.vy && message.vy.length))
                            message.vy = [];
                        if ((tag & 7) === 2) {
                            let end2 = reader.uint32() + reader.pos;
                            while (reader.pos < end2)
                                message.vy.push(reader.int32());
                        } else
                            message.vy.push(reader.int32());
                        break;
                    }
                case 3: {
                        if (!(message.vz && message.vz.length))
                            message.vz = [];
                        if ((tag & 7) === 2) {
                            let end2 = reader.uint32() + reader.pos;
                            while (reader.pos < end2)
                                message.vz.push(reader.int32());
                        } else
                            message.vz.push(reader.int32());
                        break;
                    }
                case 4: {
                        if (!(message.voxels && message.voxels.length))
                            message.voxels = [];
                        if ((tag & 7) === 2) {
                            let end2 = reader.uint32() + reader.pos;
                            while (reader.pos < end2)
                                message.voxels.push(reader.uint32());
                        } else
                            message.voxels.push(reader.uint32());
                        break;
                    }
                case 5: {
                        if (!(message.lights && message.lights.length))
                            message.lights = [];
                        if ((tag & 7) === 2) {
                            let end2 = reader.uint32() + reader.pos;
                            while (reader.pos < end2)
                                message.lights.push(reader.uint32());
                        } else
                            message.lights.push(reader.uint32());
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a BulkUpdate message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.BulkUpdate
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.BulkUpdate} BulkUpdate
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        BulkUpdate.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a BulkUpdate message.
         * @function verify
         * @memberof protocol.BulkUpdate
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        BulkUpdate.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.vx != null && message.hasOwnProperty("vx")) {
                if (!Array.isArray(message.vx))
                    return "vx: array expected";
                for (let i = 0; i < message.vx.length; ++i)
                    if (!$util.isInteger(message.vx[i]))
                        return "vx: integer[] expected";
            }
            if (message.vy != null && message.hasOwnProperty("vy")) {
                if (!Array.isArray(message.vy))
                    return "vy: array expected";
                for (let i = 0; i < message.vy.length; ++i)
                    if (!$util.isInteger(message.vy[i]))
                        return "vy: integer[] expected";
            }
            if (message.vz != null && message.hasOwnProperty("vz")) {
                if (!Array.isArray(message.vz))
                    return "vz: array expected";
                for (let i = 0; i < message.vz.length; ++i)
                    if (!$util.isInteger(message.vz[i]))
                        return "vz: integer[] expected";
            }
            if (message.voxels != null && message.hasOwnProperty("voxels")) {
                if (!Array.isArray(message.voxels))
                    return "voxels: array expected";
                for (let i = 0; i < message.voxels.length; ++i)
                    if (!$util.isInteger(message.voxels[i]))
                        return "voxels: integer[] expected";
            }
            if (message.lights != null && message.hasOwnProperty("lights")) {
                if (!Array.isArray(message.lights))
                    return "lights: array expected";
                for (let i = 0; i < message.lights.length; ++i)
                    if (!$util.isInteger(message.lights[i]))
                        return "lights: integer[] expected";
            }
            return null;
        };

        /**
         * Creates a BulkUpdate message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.BulkUpdate
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.BulkUpdate} BulkUpdate
         */
        BulkUpdate.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.BulkUpdate)
                return object;
            let message = new $root.protocol.BulkUpdate();
            if (object.vx) {
                if (!Array.isArray(object.vx))
                    throw TypeError(".protocol.BulkUpdate.vx: array expected");
                message.vx = [];
                for (let i = 0; i < object.vx.length; ++i)
                    message.vx[i] = object.vx[i] | 0;
            }
            if (object.vy) {
                if (!Array.isArray(object.vy))
                    throw TypeError(".protocol.BulkUpdate.vy: array expected");
                message.vy = [];
                for (let i = 0; i < object.vy.length; ++i)
                    message.vy[i] = object.vy[i] | 0;
            }
            if (object.vz) {
                if (!Array.isArray(object.vz))
                    throw TypeError(".protocol.BulkUpdate.vz: array expected");
                message.vz = [];
                for (let i = 0; i < object.vz.length; ++i)
                    message.vz[i] = object.vz[i] | 0;
            }
            if (object.voxels) {
                if (!Array.isArray(object.voxels))
                    throw TypeError(".protocol.BulkUpdate.voxels: array expected");
                message.voxels = [];
                for (let i = 0; i < object.voxels.length; ++i)
                    message.voxels[i] = object.voxels[i] >>> 0;
            }
            if (object.lights) {
                if (!Array.isArray(object.lights))
                    throw TypeError(".protocol.BulkUpdate.lights: array expected");
                message.lights = [];
                for (let i = 0; i < object.lights.length; ++i)
                    message.lights[i] = object.lights[i] >>> 0;
            }
            return message;
        };

        /**
         * Creates a plain object from a BulkUpdate message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.BulkUpdate
         * @static
         * @param {protocol.BulkUpdate} message BulkUpdate
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        BulkUpdate.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.arrays || options.defaults) {
                object.vx = [];
                object.vy = [];
                object.vz = [];
                object.voxels = [];
                object.lights = [];
            }
            if (message.vx && message.vx.length) {
                object.vx = [];
                for (let j = 0; j < message.vx.length; ++j)
                    object.vx[j] = message.vx[j];
            }
            if (message.vy && message.vy.length) {
                object.vy = [];
                for (let j = 0; j < message.vy.length; ++j)
                    object.vy[j] = message.vy[j];
            }
            if (message.vz && message.vz.length) {
                object.vz = [];
                for (let j = 0; j < message.vz.length; ++j)
                    object.vz[j] = message.vz[j];
            }
            if (message.voxels && message.voxels.length) {
                object.voxels = [];
                for (let j = 0; j < message.voxels.length; ++j)
                    object.voxels[j] = message.voxels[j];
            }
            if (message.lights && message.lights.length) {
                object.lights = [];
                for (let j = 0; j < message.lights.length; ++j)
                    object.lights[j] = message.lights[j];
            }
            return object;
        };

        /**
         * Converts this BulkUpdate to JSON.
         * @function toJSON
         * @memberof protocol.BulkUpdate
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        BulkUpdate.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for BulkUpdate
         * @function getTypeUrl
         * @memberof protocol.BulkUpdate
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        BulkUpdate.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.BulkUpdate";
        };

        return BulkUpdate;
    })();

    protocol.ChatMessage = (function() {

        /**
         * Properties of a ChatMessage.
         * @memberof protocol
         * @interface IChatMessage
         * @property {string|null} [type] ChatMessage type
         * @property {string|null} [sender] ChatMessage sender
         * @property {string|null} [body] ChatMessage body
         * @property {string|null} [metadata] ChatMessage metadata
         * @property {string|null} [traceId] ChatMessage traceId
         * @property {number|null} [tSendMs] ChatMessage tSendMs
         * @property {number|Long|null} [seq] ChatMessage seq
         * @property {number|null} [sentAt] ChatMessage sentAt
         */

        /**
         * Constructs a new ChatMessage.
         * @memberof protocol
         * @classdesc Represents a ChatMessage.
         * @implements IChatMessage
         * @constructor
         * @param {protocol.IChatMessage=} [properties] Properties to set
         */
        function ChatMessage(properties) {
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * ChatMessage type.
         * @member {string} type
         * @memberof protocol.ChatMessage
         * @instance
         */
        ChatMessage.prototype.type = "";

        /**
         * ChatMessage sender.
         * @member {string} sender
         * @memberof protocol.ChatMessage
         * @instance
         */
        ChatMessage.prototype.sender = "";

        /**
         * ChatMessage body.
         * @member {string} body
         * @memberof protocol.ChatMessage
         * @instance
         */
        ChatMessage.prototype.body = "";

        /**
         * ChatMessage metadata.
         * @member {string} metadata
         * @memberof protocol.ChatMessage
         * @instance
         */
        ChatMessage.prototype.metadata = "";

        /**
         * ChatMessage traceId.
         * @member {string} traceId
         * @memberof protocol.ChatMessage
         * @instance
         */
        ChatMessage.prototype.traceId = "";

        /**
         * ChatMessage tSendMs.
         * @member {number} tSendMs
         * @memberof protocol.ChatMessage
         * @instance
         */
        ChatMessage.prototype.tSendMs = 0;

        /**
         * ChatMessage seq.
         * @member {number|Long} seq
         * @memberof protocol.ChatMessage
         * @instance
         */
        ChatMessage.prototype.seq = $util.Long ? $util.Long.fromBits(0,0,true) : 0;

        /**
         * ChatMessage sentAt.
         * @member {number} sentAt
         * @memberof protocol.ChatMessage
         * @instance
         */
        ChatMessage.prototype.sentAt = 0;

        /**
         * Creates a new ChatMessage instance using the specified properties.
         * @function create
         * @memberof protocol.ChatMessage
         * @static
         * @param {protocol.IChatMessage=} [properties] Properties to set
         * @returns {protocol.ChatMessage} ChatMessage instance
         */
        ChatMessage.create = function create(properties) {
            return new ChatMessage(properties);
        };

        /**
         * Encodes the specified ChatMessage message. Does not implicitly {@link protocol.ChatMessage.verify|verify} messages.
         * @function encode
         * @memberof protocol.ChatMessage
         * @static
         * @param {protocol.IChatMessage} message ChatMessage message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ChatMessage.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.type != null && Object.hasOwnProperty.call(message, "type"))
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.type);
            if (message.sender != null && Object.hasOwnProperty.call(message, "sender"))
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.sender);
            if (message.body != null && Object.hasOwnProperty.call(message, "body"))
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.body);
            if (message.metadata != null && Object.hasOwnProperty.call(message, "metadata"))
                writer.uint32(/* id 4, wireType 2 =*/34).string(message.metadata);
            if (message.traceId != null && Object.hasOwnProperty.call(message, "traceId"))
                writer.uint32(/* id 5, wireType 2 =*/42).string(message.traceId);
            if (message.tSendMs != null && Object.hasOwnProperty.call(message, "tSendMs"))
                writer.uint32(/* id 6, wireType 1 =*/49).double(message.tSendMs);
            if (message.seq != null && Object.hasOwnProperty.call(message, "seq"))
                writer.uint32(/* id 7, wireType 0 =*/56).uint64(message.seq);
            if (message.sentAt != null && Object.hasOwnProperty.call(message, "sentAt"))
                writer.uint32(/* id 8, wireType 1 =*/65).double(message.sentAt);
            return writer;
        };

        /**
         * Encodes the specified ChatMessage message, length delimited. Does not implicitly {@link protocol.ChatMessage.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.ChatMessage
         * @static
         * @param {protocol.IChatMessage} message ChatMessage message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        ChatMessage.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a ChatMessage message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.ChatMessage
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.ChatMessage} ChatMessage
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ChatMessage.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.ChatMessage();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.type = reader.string();
                        break;
                    }
                case 2: {
                        message.sender = reader.string();
                        break;
                    }
                case 3: {
                        message.body = reader.string();
                        break;
                    }
                case 4: {
                        message.metadata = reader.string();
                        break;
                    }
                case 5: {
                        message.traceId = reader.string();
                        break;
                    }
                case 6: {
                        message.tSendMs = reader.double();
                        break;
                    }
                case 7: {
                        message.seq = reader.uint64();
                        break;
                    }
                case 8: {
                        message.sentAt = reader.double();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a ChatMessage message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.ChatMessage
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.ChatMessage} ChatMessage
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        ChatMessage.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a ChatMessage message.
         * @function verify
         * @memberof protocol.ChatMessage
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        ChatMessage.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.type != null && message.hasOwnProperty("type"))
                if (!$util.isString(message.type))
                    return "type: string expected";
            if (message.sender != null && message.hasOwnProperty("sender"))
                if (!$util.isString(message.sender))
                    return "sender: string expected";
            if (message.body != null && message.hasOwnProperty("body"))
                if (!$util.isString(message.body))
                    return "body: string expected";
            if (message.metadata != null && message.hasOwnProperty("metadata"))
                if (!$util.isString(message.metadata))
                    return "metadata: string expected";
            if (message.traceId != null && message.hasOwnProperty("traceId"))
                if (!$util.isString(message.traceId))
                    return "traceId: string expected";
            if (message.tSendMs != null && message.hasOwnProperty("tSendMs"))
                if (typeof message.tSendMs !== "number")
                    return "tSendMs: number expected";
            if (message.seq != null && message.hasOwnProperty("seq"))
                if (!$util.isInteger(message.seq) && !(message.seq && $util.isInteger(message.seq.low) && $util.isInteger(message.seq.high)))
                    return "seq: integer|Long expected";
            if (message.sentAt != null && message.hasOwnProperty("sentAt"))
                if (typeof message.sentAt !== "number")
                    return "sentAt: number expected";
            return null;
        };

        /**
         * Creates a ChatMessage message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.ChatMessage
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.ChatMessage} ChatMessage
         */
        ChatMessage.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.ChatMessage)
                return object;
            let message = new $root.protocol.ChatMessage();
            if (object.type != null)
                message.type = String(object.type);
            if (object.sender != null)
                message.sender = String(object.sender);
            if (object.body != null)
                message.body = String(object.body);
            if (object.metadata != null)
                message.metadata = String(object.metadata);
            if (object.traceId != null)
                message.traceId = String(object.traceId);
            if (object.tSendMs != null)
                message.tSendMs = Number(object.tSendMs);
            if (object.seq != null)
                if ($util.Long)
                    (message.seq = $util.Long.fromValue(object.seq)).unsigned = true;
                else if (typeof object.seq === "string")
                    message.seq = parseInt(object.seq, 10);
                else if (typeof object.seq === "number")
                    message.seq = object.seq;
                else if (typeof object.seq === "object")
                    message.seq = new $util.LongBits(object.seq.low >>> 0, object.seq.high >>> 0).toNumber(true);
            if (object.sentAt != null)
                message.sentAt = Number(object.sentAt);
            return message;
        };

        /**
         * Creates a plain object from a ChatMessage message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.ChatMessage
         * @static
         * @param {protocol.ChatMessage} message ChatMessage
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        ChatMessage.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.defaults) {
                object.type = "";
                object.sender = "";
                object.body = "";
                object.metadata = "";
                object.traceId = "";
                object.tSendMs = 0;
                if ($util.Long) {
                    let long = new $util.Long(0, 0, true);
                    object.seq = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : long;
                } else
                    object.seq = options.longs === String ? "0" : 0;
                object.sentAt = 0;
            }
            if (message.type != null && message.hasOwnProperty("type"))
                object.type = message.type;
            if (message.sender != null && message.hasOwnProperty("sender"))
                object.sender = message.sender;
            if (message.body != null && message.hasOwnProperty("body"))
                object.body = message.body;
            if (message.metadata != null && message.hasOwnProperty("metadata"))
                object.metadata = message.metadata;
            if (message.traceId != null && message.hasOwnProperty("traceId"))
                object.traceId = message.traceId;
            if (message.tSendMs != null && message.hasOwnProperty("tSendMs"))
                object.tSendMs = options.json && !isFinite(message.tSendMs) ? String(message.tSendMs) : message.tSendMs;
            if (message.seq != null && message.hasOwnProperty("seq"))
                if (typeof message.seq === "number")
                    object.seq = options.longs === String ? String(message.seq) : message.seq;
                else
                    object.seq = options.longs === String ? $util.Long.prototype.toString.call(message.seq) : options.longs === Number ? new $util.LongBits(message.seq.low >>> 0, message.seq.high >>> 0).toNumber(true) : message.seq;
            if (message.sentAt != null && message.hasOwnProperty("sentAt"))
                object.sentAt = options.json && !isFinite(message.sentAt) ? String(message.sentAt) : message.sentAt;
            return object;
        };

        /**
         * Converts this ChatMessage to JSON.
         * @function toJSON
         * @memberof protocol.ChatMessage
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        ChatMessage.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for ChatMessage
         * @function getTypeUrl
         * @memberof protocol.ChatMessage
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        ChatMessage.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.ChatMessage";
        };

        return ChatMessage;
    })();

    protocol.Voice = (function() {

        /**
         * Properties of a Voice.
         * @memberof protocol
         * @interface IVoice
         * @property {string|null} [sender] Voice sender
         * @property {number|null} [seq] Voice seq
         * @property {Uint8Array|null} [data] Voice data
         * @property {boolean|null} [end] Voice end
         */

        /**
         * Constructs a new Voice.
         * @memberof protocol
         * @classdesc Represents a Voice.
         * @implements IVoice
         * @constructor
         * @param {protocol.IVoice=} [properties] Properties to set
         */
        function Voice(properties) {
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Voice sender.
         * @member {string} sender
         * @memberof protocol.Voice
         * @instance
         */
        Voice.prototype.sender = "";

        /**
         * Voice seq.
         * @member {number} seq
         * @memberof protocol.Voice
         * @instance
         */
        Voice.prototype.seq = 0;

        /**
         * Voice data.
         * @member {Uint8Array} data
         * @memberof protocol.Voice
         * @instance
         */
        Voice.prototype.data = $util.newBuffer([]);

        /**
         * Voice end.
         * @member {boolean} end
         * @memberof protocol.Voice
         * @instance
         */
        Voice.prototype.end = false;

        /**
         * Creates a new Voice instance using the specified properties.
         * @function create
         * @memberof protocol.Voice
         * @static
         * @param {protocol.IVoice=} [properties] Properties to set
         * @returns {protocol.Voice} Voice instance
         */
        Voice.create = function create(properties) {
            return new Voice(properties);
        };

        /**
         * Encodes the specified Voice message. Does not implicitly {@link protocol.Voice.verify|verify} messages.
         * @function encode
         * @memberof protocol.Voice
         * @static
         * @param {protocol.IVoice} message Voice message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Voice.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.sender != null && Object.hasOwnProperty.call(message, "sender"))
                writer.uint32(/* id 1, wireType 2 =*/10).string(message.sender);
            if (message.seq != null && Object.hasOwnProperty.call(message, "seq"))
                writer.uint32(/* id 2, wireType 0 =*/16).uint32(message.seq);
            if (message.data != null && Object.hasOwnProperty.call(message, "data"))
                writer.uint32(/* id 3, wireType 2 =*/26).bytes(message.data);
            if (message.end != null && Object.hasOwnProperty.call(message, "end"))
                writer.uint32(/* id 4, wireType 0 =*/32).bool(message.end);
            return writer;
        };

        /**
         * Encodes the specified Voice message, length delimited. Does not implicitly {@link protocol.Voice.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Voice
         * @static
         * @param {protocol.IVoice} message Voice message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Voice.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a Voice message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Voice
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Voice} Voice
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Voice.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Voice();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.sender = reader.string();
                        break;
                    }
                case 2: {
                        message.seq = reader.uint32();
                        break;
                    }
                case 3: {
                        message.data = reader.bytes();
                        break;
                    }
                case 4: {
                        message.end = reader.bool();
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a Voice message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Voice
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Voice} Voice
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Voice.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a Voice message.
         * @function verify
         * @memberof protocol.Voice
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Voice.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.sender != null && message.hasOwnProperty("sender"))
                if (!$util.isString(message.sender))
                    return "sender: string expected";
            if (message.seq != null && message.hasOwnProperty("seq"))
                if (!$util.isInteger(message.seq))
                    return "seq: integer expected";
            if (message.data != null && message.hasOwnProperty("data"))
                if (!(message.data && typeof message.data.length === "number" || $util.isString(message.data)))
                    return "data: buffer expected";
            if (message.end != null && message.hasOwnProperty("end"))
                if (typeof message.end !== "boolean")
                    return "end: boolean expected";
            return null;
        };

        /**
         * Creates a Voice message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Voice
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Voice} Voice
         */
        Voice.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Voice)
                return object;
            let message = new $root.protocol.Voice();
            if (object.sender != null)
                message.sender = String(object.sender);
            if (object.seq != null)
                message.seq = object.seq >>> 0;
            if (object.data != null)
                if (typeof object.data === "string")
                    $util.base64.decode(object.data, message.data = $util.newBuffer($util.base64.length(object.data)), 0);
                else if (object.data.length >= 0)
                    message.data = object.data;
            if (object.end != null)
                message.end = Boolean(object.end);
            return message;
        };

        /**
         * Creates a plain object from a Voice message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Voice
         * @static
         * @param {protocol.Voice} message Voice
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Voice.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.defaults) {
                object.sender = "";
                object.seq = 0;
                if (options.bytes === String)
                    object.data = "";
                else {
                    object.data = [];
                    if (options.bytes !== Array)
                        object.data = $util.newBuffer(object.data);
                }
                object.end = false;
            }
            if (message.sender != null && message.hasOwnProperty("sender"))
                object.sender = message.sender;
            if (message.seq != null && message.hasOwnProperty("seq"))
                object.seq = message.seq;
            if (message.data != null && message.hasOwnProperty("data"))
                object.data = options.bytes === String ? $util.base64.encode(message.data, 0, message.data.length) : options.bytes === Array ? Array.prototype.slice.call(message.data) : message.data;
            if (message.end != null && message.hasOwnProperty("end"))
                object.end = message.end;
            return object;
        };

        /**
         * Converts this Voice to JSON.
         * @function toJSON
         * @memberof protocol.Voice
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Voice.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Voice
         * @function getTypeUrl
         * @memberof protocol.Voice
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Voice.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Voice";
        };

        return Voice;
    })();

    protocol.Message = (function() {

        /**
         * Properties of a Message.
         * @memberof protocol
         * @interface IMessage
         * @property {protocol.Message.Type|null} [type] Message type
         * @property {string|null} [json] Message json
         * @property {string|null} [text] Message text
         * @property {number|Long|null} [tick] Message tick
         * @property {protocol.IMethod|null} [method] Message method
         * @property {protocol.IChatMessage|null} [chat] Message chat
         * @property {Array.<protocol.IPeer>|null} [peers] Message peers
         * @property {Array.<protocol.IEntity>|null} [entities] Message entities
         * @property {Array.<protocol.IChunk>|null} [chunks] Message chunks
         * @property {Array.<protocol.IEvent>|null} [events] Message events
         * @property {Array.<protocol.IUpdate>|null} [updates] Message updates
         * @property {string|null} [worldName] Message worldName
         * @property {protocol.IBulkUpdate|null} [bulkUpdate] Message bulkUpdate
         * @property {Array.<protocol.IVoice>|null} [voices] Message voices
         */

        /**
         * Constructs a new Message.
         * @memberof protocol
         * @classdesc Represents a Message.
         * @implements IMessage
         * @constructor
         * @param {protocol.IMessage=} [properties] Properties to set
         */
        function Message(properties) {
            this.peers = [];
            this.entities = [];
            this.chunks = [];
            this.events = [];
            this.updates = [];
            this.voices = [];
            if (properties)
                for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                    if (properties[keys[i]] != null)
                        this[keys[i]] = properties[keys[i]];
        }

        /**
         * Message type.
         * @member {protocol.Message.Type} type
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.type = 0;

        /**
         * Message json.
         * @member {string} json
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.json = "";

        /**
         * Message text.
         * @member {string} text
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.text = "";

        /**
         * Message tick.
         * @member {number|Long} tick
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.tick = $util.Long ? $util.Long.fromBits(0,0,true) : 0;

        /**
         * Message method.
         * @member {protocol.IMethod|null|undefined} method
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.method = null;

        /**
         * Message chat.
         * @member {protocol.IChatMessage|null|undefined} chat
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.chat = null;

        /**
         * Message peers.
         * @member {Array.<protocol.IPeer>} peers
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.peers = $util.emptyArray;

        /**
         * Message entities.
         * @member {Array.<protocol.IEntity>} entities
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.entities = $util.emptyArray;

        /**
         * Message chunks.
         * @member {Array.<protocol.IChunk>} chunks
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.chunks = $util.emptyArray;

        /**
         * Message events.
         * @member {Array.<protocol.IEvent>} events
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.events = $util.emptyArray;

        /**
         * Message updates.
         * @member {Array.<protocol.IUpdate>} updates
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.updates = $util.emptyArray;

        /**
         * Message worldName.
         * @member {string} worldName
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.worldName = "";

        /**
         * Message bulkUpdate.
         * @member {protocol.IBulkUpdate|null|undefined} bulkUpdate
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.bulkUpdate = null;

        /**
         * Message voices.
         * @member {Array.<protocol.IVoice>} voices
         * @memberof protocol.Message
         * @instance
         */
        Message.prototype.voices = $util.emptyArray;

        /**
         * Creates a new Message instance using the specified properties.
         * @function create
         * @memberof protocol.Message
         * @static
         * @param {protocol.IMessage=} [properties] Properties to set
         * @returns {protocol.Message} Message instance
         */
        Message.create = function create(properties) {
            return new Message(properties);
        };

        /**
         * Encodes the specified Message message. Does not implicitly {@link protocol.Message.verify|verify} messages.
         * @function encode
         * @memberof protocol.Message
         * @static
         * @param {protocol.IMessage} message Message message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Message.encode = function encode(message, writer) {
            if (!writer)
                writer = $Writer.create();
            if (message.type != null && Object.hasOwnProperty.call(message, "type"))
                writer.uint32(/* id 1, wireType 0 =*/8).int32(message.type);
            if (message.json != null && Object.hasOwnProperty.call(message, "json"))
                writer.uint32(/* id 2, wireType 2 =*/18).string(message.json);
            if (message.text != null && Object.hasOwnProperty.call(message, "text"))
                writer.uint32(/* id 3, wireType 2 =*/26).string(message.text);
            if (message.method != null && Object.hasOwnProperty.call(message, "method"))
                $root.protocol.Method.encode(message.method, writer.uint32(/* id 4, wireType 2 =*/34).fork()).ldelim();
            if (message.chat != null && Object.hasOwnProperty.call(message, "chat"))
                $root.protocol.ChatMessage.encode(message.chat, writer.uint32(/* id 5, wireType 2 =*/42).fork()).ldelim();
            if (message.peers != null && message.peers.length)
                for (let i = 0; i < message.peers.length; ++i)
                    $root.protocol.Peer.encode(message.peers[i], writer.uint32(/* id 6, wireType 2 =*/50).fork()).ldelim();
            if (message.entities != null && message.entities.length)
                for (let i = 0; i < message.entities.length; ++i)
                    $root.protocol.Entity.encode(message.entities[i], writer.uint32(/* id 7, wireType 2 =*/58).fork()).ldelim();
            if (message.chunks != null && message.chunks.length)
                for (let i = 0; i < message.chunks.length; ++i)
                    $root.protocol.Chunk.encode(message.chunks[i], writer.uint32(/* id 8, wireType 2 =*/66).fork()).ldelim();
            if (message.events != null && message.events.length)
                for (let i = 0; i < message.events.length; ++i)
                    $root.protocol.Event.encode(message.events[i], writer.uint32(/* id 9, wireType 2 =*/74).fork()).ldelim();
            if (message.updates != null && message.updates.length)
                for (let i = 0; i < message.updates.length; ++i)
                    $root.protocol.Update.encode(message.updates[i], writer.uint32(/* id 10, wireType 2 =*/82).fork()).ldelim();
            if (message.worldName != null && Object.hasOwnProperty.call(message, "worldName"))
                writer.uint32(/* id 11, wireType 2 =*/90).string(message.worldName);
            if (message.tick != null && Object.hasOwnProperty.call(message, "tick"))
                writer.uint32(/* id 12, wireType 0 =*/96).uint64(message.tick);
            if (message.bulkUpdate != null && Object.hasOwnProperty.call(message, "bulkUpdate"))
                $root.protocol.BulkUpdate.encode(message.bulkUpdate, writer.uint32(/* id 15, wireType 2 =*/122).fork()).ldelim();
            if (message.voices != null && message.voices.length)
                for (let i = 0; i < message.voices.length; ++i)
                    $root.protocol.Voice.encode(message.voices[i], writer.uint32(/* id 16, wireType 2 =*/130).fork()).ldelim();
            return writer;
        };

        /**
         * Encodes the specified Message message, length delimited. Does not implicitly {@link protocol.Message.verify|verify} messages.
         * @function encodeDelimited
         * @memberof protocol.Message
         * @static
         * @param {protocol.IMessage} message Message message or plain object to encode
         * @param {$protobuf.Writer} [writer] Writer to encode to
         * @returns {$protobuf.Writer} Writer
         */
        Message.encodeDelimited = function encodeDelimited(message, writer) {
            return this.encode(message, writer).ldelim();
        };

        /**
         * Decodes a Message message from the specified reader or buffer.
         * @function decode
         * @memberof protocol.Message
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @param {number} [length] Message length if known beforehand
         * @returns {protocol.Message} Message
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Message.decode = function decode(reader, length, error) {
            if (!(reader instanceof $Reader))
                reader = $Reader.create(reader);
            let end = length === undefined ? reader.len : reader.pos + length, message = new $root.protocol.Message();
            while (reader.pos < end) {
                let tag = reader.uint32();
                if (tag === error)
                    break;
                switch (tag >>> 3) {
                case 1: {
                        message.type = reader.int32();
                        break;
                    }
                case 2: {
                        message.json = reader.string();
                        break;
                    }
                case 3: {
                        message.text = reader.string();
                        break;
                    }
                case 12: {
                        message.tick = reader.uint64();
                        break;
                    }
                case 4: {
                        message.method = $root.protocol.Method.decode(reader, reader.uint32());
                        break;
                    }
                case 5: {
                        message.chat = $root.protocol.ChatMessage.decode(reader, reader.uint32());
                        break;
                    }
                case 6: {
                        if (!(message.peers && message.peers.length))
                            message.peers = [];
                        message.peers.push($root.protocol.Peer.decode(reader, reader.uint32()));
                        break;
                    }
                case 7: {
                        if (!(message.entities && message.entities.length))
                            message.entities = [];
                        message.entities.push($root.protocol.Entity.decode(reader, reader.uint32()));
                        break;
                    }
                case 8: {
                        if (!(message.chunks && message.chunks.length))
                            message.chunks = [];
                        message.chunks.push($root.protocol.Chunk.decode(reader, reader.uint32()));
                        break;
                    }
                case 9: {
                        if (!(message.events && message.events.length))
                            message.events = [];
                        message.events.push($root.protocol.Event.decode(reader, reader.uint32()));
                        break;
                    }
                case 10: {
                        if (!(message.updates && message.updates.length))
                            message.updates = [];
                        message.updates.push($root.protocol.Update.decode(reader, reader.uint32()));
                        break;
                    }
                case 11: {
                        message.worldName = reader.string();
                        break;
                    }
                case 15: {
                        message.bulkUpdate = $root.protocol.BulkUpdate.decode(reader, reader.uint32());
                        break;
                    }
                case 16: {
                        if (!(message.voices && message.voices.length))
                            message.voices = [];
                        message.voices.push($root.protocol.Voice.decode(reader, reader.uint32()));
                        break;
                    }
                default:
                    reader.skipType(tag & 7);
                    break;
                }
            }
            return message;
        };

        /**
         * Decodes a Message message from the specified reader or buffer, length delimited.
         * @function decodeDelimited
         * @memberof protocol.Message
         * @static
         * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
         * @returns {protocol.Message} Message
         * @throws {Error} If the payload is not a reader or valid buffer
         * @throws {$protobuf.util.ProtocolError} If required fields are missing
         */
        Message.decodeDelimited = function decodeDelimited(reader) {
            if (!(reader instanceof $Reader))
                reader = new $Reader(reader);
            return this.decode(reader, reader.uint32());
        };

        /**
         * Verifies a Message message.
         * @function verify
         * @memberof protocol.Message
         * @static
         * @param {Object.<string,*>} message Plain object to verify
         * @returns {string|null} `null` if valid, otherwise the reason why it is not
         */
        Message.verify = function verify(message) {
            if (typeof message !== "object" || message === null)
                return "object expected";
            if (message.type != null && message.hasOwnProperty("type"))
                switch (message.type) {
                default:
                    return "type: enum value expected";
                case 0:
                case 1:
                case 2:
                case 3:
                case 4:
                case 5:
                case 6:
                case 7:
                case 8:
                case 9:
                case 10:
                case 11:
                case 12:
                case 13:
                case 14:
                case 15:
                    break;
                }
            if (message.json != null && message.hasOwnProperty("json"))
                if (!$util.isString(message.json))
                    return "json: string expected";
            if (message.text != null && message.hasOwnProperty("text"))
                if (!$util.isString(message.text))
                    return "text: string expected";
            if (message.tick != null && message.hasOwnProperty("tick"))
                if (!$util.isInteger(message.tick) && !(message.tick && $util.isInteger(message.tick.low) && $util.isInteger(message.tick.high)))
                    return "tick: integer|Long expected";
            if (message.method != null && message.hasOwnProperty("method")) {
                let error = $root.protocol.Method.verify(message.method);
                if (error)
                    return "method." + error;
            }
            if (message.chat != null && message.hasOwnProperty("chat")) {
                let error = $root.protocol.ChatMessage.verify(message.chat);
                if (error)
                    return "chat." + error;
            }
            if (message.peers != null && message.hasOwnProperty("peers")) {
                if (!Array.isArray(message.peers))
                    return "peers: array expected";
                for (let i = 0; i < message.peers.length; ++i) {
                    let error = $root.protocol.Peer.verify(message.peers[i]);
                    if (error)
                        return "peers." + error;
                }
            }
            if (message.entities != null && message.hasOwnProperty("entities")) {
                if (!Array.isArray(message.entities))
                    return "entities: array expected";
                for (let i = 0; i < message.entities.length; ++i) {
                    let error = $root.protocol.Entity.verify(message.entities[i]);
                    if (error)
                        return "entities." + error;
                }
            }
            if (message.chunks != null && message.hasOwnProperty("chunks")) {
                if (!Array.isArray(message.chunks))
                    return "chunks: array expected";
                for (let i = 0; i < message.chunks.length; ++i) {
                    let error = $root.protocol.Chunk.verify(message.chunks[i]);
                    if (error)
                        return "chunks." + error;
                }
            }
            if (message.events != null && message.hasOwnProperty("events")) {
                if (!Array.isArray(message.events))
                    return "events: array expected";
                for (let i = 0; i < message.events.length; ++i) {
                    let error = $root.protocol.Event.verify(message.events[i]);
                    if (error)
                        return "events." + error;
                }
            }
            if (message.updates != null && message.hasOwnProperty("updates")) {
                if (!Array.isArray(message.updates))
                    return "updates: array expected";
                for (let i = 0; i < message.updates.length; ++i) {
                    let error = $root.protocol.Update.verify(message.updates[i]);
                    if (error)
                        return "updates." + error;
                }
            }
            if (message.worldName != null && message.hasOwnProperty("worldName"))
                if (!$util.isString(message.worldName))
                    return "worldName: string expected";
            if (message.bulkUpdate != null && message.hasOwnProperty("bulkUpdate")) {
                let error = $root.protocol.BulkUpdate.verify(message.bulkUpdate);
                if (error)
                    return "bulkUpdate." + error;
            }
            if (message.voices != null && message.hasOwnProperty("voices")) {
                if (!Array.isArray(message.voices))
                    return "voices: array expected";
                for (let i = 0; i < message.voices.length; ++i) {
                    let error = $root.protocol.Voice.verify(message.voices[i]);
                    if (error)
                        return "voices." + error;
                }
            }
            return null;
        };

        /**
         * Creates a Message message from a plain object. Also converts values to their respective internal types.
         * @function fromObject
         * @memberof protocol.Message
         * @static
         * @param {Object.<string,*>} object Plain object
         * @returns {protocol.Message} Message
         */
        Message.fromObject = function fromObject(object) {
            if (object instanceof $root.protocol.Message)
                return object;
            let message = new $root.protocol.Message();
            switch (object.type) {
            default:
                if (typeof object.type === "number") {
                    message.type = object.type;
                    break;
                }
                break;
            case "INIT":
            case 0:
                message.type = 0;
                break;
            case "JOIN":
            case 1:
                message.type = 1;
                break;
            case "LEAVE":
            case 2:
                message.type = 2;
                break;
            case "ERROR":
            case 3:
                message.type = 3;
                break;
            case "PEER":
            case 4:
                message.type = 4;
                break;
            case "ENTITY":
            case 5:
                message.type = 5;
                break;
            case "LOAD":
            case 6:
                message.type = 6;
                break;
            case "UNLOAD":
            case 7:
                message.type = 7;
                break;
            case "UPDATE":
            case 8:
                message.type = 8;
                break;
            case "METHOD":
            case 9:
                message.type = 9;
                break;
            case "CHAT":
            case 10:
                message.type = 10;
                break;
            case "TRANSPORT":
            case 11:
                message.type = 11;
                break;
            case "EVENT":
            case 12:
                message.type = 12;
                break;
            case "ACTION":
            case 13:
                message.type = 13;
                break;
            case "STATS":
            case 14:
                message.type = 14;
                break;
            case "VOICE":
            case 15:
                message.type = 15;
                break;
            }
            if (object.json != null)
                message.json = String(object.json);
            if (object.text != null)
                message.text = String(object.text);
            if (object.tick != null)
                if ($util.Long)
                    (message.tick = $util.Long.fromValue(object.tick)).unsigned = true;
                else if (typeof object.tick === "string")
                    message.tick = parseInt(object.tick, 10);
                else if (typeof object.tick === "number")
                    message.tick = object.tick;
                else if (typeof object.tick === "object")
                    message.tick = new $util.LongBits(object.tick.low >>> 0, object.tick.high >>> 0).toNumber(true);
            if (object.method != null) {
                if (typeof object.method !== "object")
                    throw TypeError(".protocol.Message.method: object expected");
                message.method = $root.protocol.Method.fromObject(object.method);
            }
            if (object.chat != null) {
                if (typeof object.chat !== "object")
                    throw TypeError(".protocol.Message.chat: object expected");
                message.chat = $root.protocol.ChatMessage.fromObject(object.chat);
            }
            if (object.peers) {
                if (!Array.isArray(object.peers))
                    throw TypeError(".protocol.Message.peers: array expected");
                message.peers = [];
                for (let i = 0; i < object.peers.length; ++i) {
                    if (typeof object.peers[i] !== "object")
                        throw TypeError(".protocol.Message.peers: object expected");
                    message.peers[i] = $root.protocol.Peer.fromObject(object.peers[i]);
                }
            }
            if (object.entities) {
                if (!Array.isArray(object.entities))
                    throw TypeError(".protocol.Message.entities: array expected");
                message.entities = [];
                for (let i = 0; i < object.entities.length; ++i) {
                    if (typeof object.entities[i] !== "object")
                        throw TypeError(".protocol.Message.entities: object expected");
                    message.entities[i] = $root.protocol.Entity.fromObject(object.entities[i]);
                }
            }
            if (object.chunks) {
                if (!Array.isArray(object.chunks))
                    throw TypeError(".protocol.Message.chunks: array expected");
                message.chunks = [];
                for (let i = 0; i < object.chunks.length; ++i) {
                    if (typeof object.chunks[i] !== "object")
                        throw TypeError(".protocol.Message.chunks: object expected");
                    message.chunks[i] = $root.protocol.Chunk.fromObject(object.chunks[i]);
                }
            }
            if (object.events) {
                if (!Array.isArray(object.events))
                    throw TypeError(".protocol.Message.events: array expected");
                message.events = [];
                for (let i = 0; i < object.events.length; ++i) {
                    if (typeof object.events[i] !== "object")
                        throw TypeError(".protocol.Message.events: object expected");
                    message.events[i] = $root.protocol.Event.fromObject(object.events[i]);
                }
            }
            if (object.updates) {
                if (!Array.isArray(object.updates))
                    throw TypeError(".protocol.Message.updates: array expected");
                message.updates = [];
                for (let i = 0; i < object.updates.length; ++i) {
                    if (typeof object.updates[i] !== "object")
                        throw TypeError(".protocol.Message.updates: object expected");
                    message.updates[i] = $root.protocol.Update.fromObject(object.updates[i]);
                }
            }
            if (object.worldName != null)
                message.worldName = String(object.worldName);
            if (object.bulkUpdate != null) {
                if (typeof object.bulkUpdate !== "object")
                    throw TypeError(".protocol.Message.bulkUpdate: object expected");
                message.bulkUpdate = $root.protocol.BulkUpdate.fromObject(object.bulkUpdate);
            }
            if (object.voices) {
                if (!Array.isArray(object.voices))
                    throw TypeError(".protocol.Message.voices: array expected");
                message.voices = [];
                for (let i = 0; i < object.voices.length; ++i) {
                    if (typeof object.voices[i] !== "object")
                        throw TypeError(".protocol.Message.voices: object expected");
                    message.voices[i] = $root.protocol.Voice.fromObject(object.voices[i]);
                }
            }
            return message;
        };

        /**
         * Creates a plain object from a Message message. Also converts values to other types if specified.
         * @function toObject
         * @memberof protocol.Message
         * @static
         * @param {protocol.Message} message Message
         * @param {$protobuf.IConversionOptions} [options] Conversion options
         * @returns {Object.<string,*>} Plain object
         */
        Message.toObject = function toObject(message, options) {
            if (!options)
                options = {};
            let object = {};
            if (options.arrays || options.defaults) {
                object.peers = [];
                object.entities = [];
                object.chunks = [];
                object.events = [];
                object.updates = [];
                object.voices = [];
            }
            if (options.defaults) {
                object.type = options.enums === String ? "INIT" : 0;
                object.json = "";
                object.text = "";
                object.method = null;
                object.chat = null;
                object.worldName = "";
                if ($util.Long) {
                    let long = new $util.Long(0, 0, true);
                    object.tick = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : long;
                } else
                    object.tick = options.longs === String ? "0" : 0;
                object.bulkUpdate = null;
            }
            if (message.type != null && message.hasOwnProperty("type"))
                object.type = options.enums === String ? $root.protocol.Message.Type[message.type] === undefined ? message.type : $root.protocol.Message.Type[message.type] : message.type;
            if (message.json != null && message.hasOwnProperty("json"))
                object.json = message.json;
            if (message.text != null && message.hasOwnProperty("text"))
                object.text = message.text;
            if (message.method != null && message.hasOwnProperty("method"))
                object.method = $root.protocol.Method.toObject(message.method, options);
            if (message.chat != null && message.hasOwnProperty("chat"))
                object.chat = $root.protocol.ChatMessage.toObject(message.chat, options);
            if (message.peers && message.peers.length) {
                object.peers = [];
                for (let j = 0; j < message.peers.length; ++j)
                    object.peers[j] = $root.protocol.Peer.toObject(message.peers[j], options);
            }
            if (message.entities && message.entities.length) {
                object.entities = [];
                for (let j = 0; j < message.entities.length; ++j)
                    object.entities[j] = $root.protocol.Entity.toObject(message.entities[j], options);
            }
            if (message.chunks && message.chunks.length) {
                object.chunks = [];
                for (let j = 0; j < message.chunks.length; ++j)
                    object.chunks[j] = $root.protocol.Chunk.toObject(message.chunks[j], options);
            }
            if (message.events && message.events.length) {
                object.events = [];
                for (let j = 0; j < message.events.length; ++j)
                    object.events[j] = $root.protocol.Event.toObject(message.events[j], options);
            }
            if (message.updates && message.updates.length) {
                object.updates = [];
                for (let j = 0; j < message.updates.length; ++j)
                    object.updates[j] = $root.protocol.Update.toObject(message.updates[j], options);
            }
            if (message.worldName != null && message.hasOwnProperty("worldName"))
                object.worldName = message.worldName;
            if (message.tick != null && message.hasOwnProperty("tick"))
                if (typeof message.tick === "number")
                    object.tick = options.longs === String ? String(message.tick) : message.tick;
                else
                    object.tick = options.longs === String ? $util.Long.prototype.toString.call(message.tick) : options.longs === Number ? new $util.LongBits(message.tick.low >>> 0, message.tick.high >>> 0).toNumber(true) : message.tick;
            if (message.bulkUpdate != null && message.hasOwnProperty("bulkUpdate"))
                object.bulkUpdate = $root.protocol.BulkUpdate.toObject(message.bulkUpdate, options);
            if (message.voices && message.voices.length) {
                object.voices = [];
                for (let j = 0; j < message.voices.length; ++j)
                    object.voices[j] = $root.protocol.Voice.toObject(message.voices[j], options);
            }
            return object;
        };

        /**
         * Converts this Message to JSON.
         * @function toJSON
         * @memberof protocol.Message
         * @instance
         * @returns {Object.<string,*>} JSON object
         */
        Message.prototype.toJSON = function toJSON() {
            return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
        };

        /**
         * Gets the default type url for Message
         * @function getTypeUrl
         * @memberof protocol.Message
         * @static
         * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
         * @returns {string} The default type url
         */
        Message.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
            if (typeUrlPrefix === undefined) {
                typeUrlPrefix = "type.googleapis.com";
            }
            return typeUrlPrefix + "/protocol.Message";
        };

        /**
         * Type enum.
         * @name protocol.Message.Type
         * @enum {number}
         * @property {number} INIT=0 INIT value
         * @property {number} JOIN=1 JOIN value
         * @property {number} LEAVE=2 LEAVE value
         * @property {number} ERROR=3 ERROR value
         * @property {number} PEER=4 PEER value
         * @property {number} ENTITY=5 ENTITY value
         * @property {number} LOAD=6 LOAD value
         * @property {number} UNLOAD=7 UNLOAD value
         * @property {number} UPDATE=8 UPDATE value
         * @property {number} METHOD=9 METHOD value
         * @property {number} CHAT=10 CHAT value
         * @property {number} TRANSPORT=11 TRANSPORT value
         * @property {number} EVENT=12 EVENT value
         * @property {number} ACTION=13 ACTION value
         * @property {number} STATS=14 STATS value
         * @property {number} VOICE=15 VOICE value
         */
        Message.Type = (function() {
            const valuesById = {}, values = Object.create(valuesById);
            values[valuesById[0] = "INIT"] = 0;
            values[valuesById[1] = "JOIN"] = 1;
            values[valuesById[2] = "LEAVE"] = 2;
            values[valuesById[3] = "ERROR"] = 3;
            values[valuesById[4] = "PEER"] = 4;
            values[valuesById[5] = "ENTITY"] = 5;
            values[valuesById[6] = "LOAD"] = 6;
            values[valuesById[7] = "UNLOAD"] = 7;
            values[valuesById[8] = "UPDATE"] = 8;
            values[valuesById[9] = "METHOD"] = 9;
            values[valuesById[10] = "CHAT"] = 10;
            values[valuesById[11] = "TRANSPORT"] = 11;
            values[valuesById[12] = "EVENT"] = 12;
            values[valuesById[13] = "ACTION"] = 13;
            values[valuesById[14] = "STATS"] = 14;
            values[valuesById[15] = "VOICE"] = 15;
            return values;
        })();

        return Message;
    })();

    return protocol;
})();

export { $root as default };
